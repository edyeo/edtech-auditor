import { gradeChoice, loadAnswerKey } from '@/lib/answer-key'
import {
  enqueueAttempt,
  enqueueReview,
  flushAttemptQueue,
  getPendingQueue,
  hasPendingAttempts,
  setQueueOwner,
} from '@/lib/attempt-queue'
import { importLocalLearnerDataOnce } from '@/lib/import-local-learner-data'
import {
  LearnerApiError,
  deleteChoiceMark,
  deleteMark,
  deleteOxMark,
  deletePage,
  deleteVocabularyImage,
  deleteVocabularyTerm,
  fromReview,
  toReview,
  fetchLearnerState,
  fetchMiniTests,
  postAttempt,
  patchVocabularyTerm,
  postMiniTest,
  postVocabularyImage,
  postVocabularyTerm,
  putChoiceMark,
  putMark,
  putOxMark,
  putPage,
} from '@/lib/learner.api'
import { INITIAL_LEARNER_STATE, learnerStore, type LearnerState } from '@/lib/learner-state.store'
import type {
  MiniTestRecord,
  OxStats,
  QuestionMark,
  QuestionMarkMap,
  ReviewState,
  VocabularyImage,
} from '@/types/learner.types'
import { termKey } from '@/lib/vocabulary-term'
import type { AnswerCheckResponse } from '@/types/question.types'

function notify(message: string): void {
  learnerStore.update((state) => ({ ...state, notice: message }))
}

/** Forget the previous account's data (sign-out / account switch) so it never shows for the next user. */
export function resetLearnerState(): void {
  learnerStore.update(() => INITIAL_LEARNER_STATE)
}

export function dismissLearnerNotice(): void {
  learnerStore.update((state) => ({ ...state, notice: null }))
}

let hydrating: Promise<void> | null = null

/** Load the learner's server-side data into the in-memory store (also retries after an error). */
export function hydrateLearnerState(): Promise<void> {
  // Callers racing (React StrictMode double effect, quick retry clicks) share one load.
  hydrating ??= loadLearnerState().finally(() => {
    hydrating = null
  })
  return hydrating
}

/**
 * Answers that could not be sent yet (e.g. the server is unavailable) are still the learner's: lay them over the
 * loaded state so a question just graded does not turn back into "not attempted", and say that they are waiting.
 */
async function showUnsentAnswers(): Promise<void> {
  const pending = getPendingQueue()
  const key = await loadAnswerKey().catch(() => null)
  if (key) {
    for (const attempt of pending.attempts) {
      if (attempt.kind === 'question') {
        const check = gradeChoice(key, attempt.question_id, attempt.selected_index)
        if (check) countAnswerLocally(attempt.question_id, check.is_correct)
      } else {
        const isTrue = key.ox[`${attempt.question_id}#${attempt.statement_index}`]
        if (isTrue !== undefined) countOxAnswerLocally(`${attempt.question_id}#${attempt.statement_index}`, (attempt.answer === 'O') === isTrue)
      }
    }
  }
  learnerStore.update((s) => ({
    ...s,
    review: { ...s.review, ...Object.fromEntries(Object.entries(pending.review).map(([id, wire]) => [id, toReview(wire)])) },
  }))
  notify(`풀이 기록 ${pending.attempts.length}개가 아직 서버에 저장되지 않았습니다. 잠시 후 자동으로 다시 보냅니다.`)
}

async function loadLearnerState(): Promise<void> {
  learnerStore.update((state) => ({ ...state, status: 'loading', error: null }))
  try {
    await importLocalLearnerDataOnce()
    // Answers left over from an earlier visit are sent first, so the counts loaded below include them.
    await setQueueOwner()
    await flushAttemptQueue()
    const [state, history] = await Promise.all([fetchLearnerState(), fetchMiniTests()])
    learnerStore.update((current) => ({ ...current, ...state, history, status: 'ready', error: null }))
    void loadAnswerKey().catch(() => undefined) // warm up, so the first grading is instant
    if (hasPendingAttempts()) await showUnsentAnswers()
  } catch {
    learnerStore.update((state) => ({
      ...state,
      status: 'error',
      error: '학습 기록을 불러오지 못했습니다. 서버나 데이터베이스 연결을 확인해 주세요.',
    }))
  }
}

// Marker edits are sent as "set the count to N". Taps are coalesced per key: while a request is
// in flight only the latest wanted count is remembered and sent next, so quick taps cannot land out of
// order and an older response never overwrites a newer tap.
const wantedMarkCounts = new Map<string, number>()
const flushingMarks = new Set<string>()

/** Where one kind of marker (on a question, or on an O/X statement) lives and how it is saved. */
type MarkChannel = {
  read: (state: LearnerState) => QuestionMarkMap
  write: (state: LearnerState, marks: QuestionMarkMap) => LearnerState
  save: (key: string, count: number) => Promise<QuestionMark>
  /** Remove every marker of the key; may update other state the server returns with it. */
  remove: (key: string) => Promise<void>
}

const QUESTION_MARKS: MarkChannel = {
  read: (state) => state.marks,
  write: (state, marks) => ({ ...state, marks }),
  save: putMark,
  remove: async (questionId) => {
    const stats = await deleteMark(questionId)
    if (stats) learnerStore.update((s) => ({ ...s, stats: { ...s.stats, [questionId]: stats } }))
  },
}

const OX_STATEMENT_MARKS: MarkChannel = {
  read: (state) => state.oxMarks,
  write: (state, oxMarks) => ({ ...state, oxMarks }),
  save: putOxMark,
  remove: deleteOxMark,
}

const CHOICE_MARKS: MarkChannel = {
  read: (state) => state.choiceMarks,
  write: (state, choiceMarks) => ({ ...state, choiceMarks }),
  save: putChoiceMark,
  remove: deleteChoiceMark,
}

/** Marker box +/- buttons of one answer choice, keyed "question_id#choice_index". */
export function setChoiceMarkCount(choiceKey: string, count: number): void {
  setMarkCount(CHOICE_MARKS, choiceKey, count)
}

/** Marker box +/- buttons of a question. Optimistic: the UI changes at once and rolls back if the server refuses. */
export function setQuestionMarkCount(questionId: string, count: number): void {
  setMarkCount(QUESTION_MARKS, questionId, count)
}

/** Marker box +/- buttons of one O/X statement, keyed "question_id#statement_index". */
export function setOxStatementMarkCount(statementKey: string, count: number): void {
  setMarkCount(OX_STATEMENT_MARKS, statementKey, count)
}

function setMarkCount(channel: MarkChannel, key: string, count: number): void {
  const before = learnerStore.getSnapshot()
  const next = Math.min(Math.max(count, 0), before.maxMarkCount)
  const confirmedMark = channel.read(before)[key]
  if (next === (confirmedMark?.count ?? 0) && !flushingMarks.has(key)) return

  wantedMarkCounts.set(key, next)
  learnerStore.update((s) => channel.write(s, withMarkCount(channel.read(s), key, next)))
  void flushMarkCount(channel, key, confirmedMark)
}

function withMarkCount(marks: QuestionMarkMap, key: string, count: number): QuestionMarkMap {
  if (count === 0) {
    const { [key]: _removed, ...rest } = marks
    return rest
  }
  const existing = marks[key]
  return {
    ...marks,
    [key]: existing ? { ...existing, count } : { markedAt: new Date().toISOString(), source: 'manual', count },
  }
}

async function flushMarkCount(
  channel: MarkChannel,
  key: string,
  confirmedMark: QuestionMark | undefined,
): Promise<void> {
  if (flushingMarks.has(key)) return
  flushingMarks.add(key)
  let confirmed = confirmedMark
  try {
    for (;;) {
      const wanted = wantedMarkCounts.get(key) ?? 0
      if (wanted === 0) {
        if (confirmed) await channel.remove(key)
        confirmed = undefined
      } else if (wanted !== confirmed?.count) {
        confirmed = await channel.save(key, wanted)
      }
      if ((wantedMarkCounts.get(key) ?? 0) === wanted) break
    }
    if (confirmed) {
      const mark = confirmed
      learnerStore.update((s) => channel.write(s, { ...channel.read(s), [key]: mark }))
    }
  } catch {
    learnerStore.update((s) =>
      channel.write(s, confirmed ? { ...channel.read(s), [key]: confirmed } : withMarkCount(channel.read(s), key, 0)),
    )
    notify('마커를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.')
  } finally {
    wantedMarkCounts.delete(key)
    flushingMarks.delete(key)
  }
}

/** Note (or, with null, clear) the textbook page of a question. Optimistic; a failed save restores the old page. */
export async function setQuestionPage(questionId: string, page: string | null): Promise<void> {
  const before = learnerStore.getSnapshot().pages[questionId] ?? null
  if (page === before) return
  const withPage = (s: LearnerState, value: string | null): LearnerState => {
    const { [questionId]: _old, ...rest } = s.pages
    return { ...s, pages: value === null ? rest : { ...rest, [questionId]: value } }
  }
  learnerStore.update((s) => withPage(s, page))
  try {
    if (page === null) await deletePage(questionId)
    else await putPage(questionId, page)
  } catch {
    learnerStore.update((s) => withPage(s, before))
    notify('페이지 메모를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.')
  }
}

/** Save a selected word. Resolves to false (with a notice) when it could not be saved. */
export async function saveVocabularyTerm(
  term: string,
  sourceQuestionId: string | null,
  section: string | null = null,
): Promise<boolean> {
  try {
    const saved = await postVocabularyTerm(term, sourceQuestionId, section)
    learnerStore.update((s) => ({ ...s, vocabulary: { ...s.vocabulary, [termKey(saved.term)]: saved } }))
    return true
  } catch (error) {
    const isFull = error instanceof LearnerApiError && error.status === 409
    notify(isFull ? '단어장이 가득 찼습니다. 쓰지 않는 단어를 지우고 다시 저장해 주세요.' : '단어를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.')
    return false
  }
}

/** Change a saved word's memo or studied flag. Optimistic; a failed save restores the old values. */
export async function updateVocabularyTerm(
  term: string,
  change: { memo?: string; studied?: boolean; active?: boolean; section?: string | null },
): Promise<void> {
  const key = termKey(term)
  const before = learnerStore.getSnapshot().vocabulary[key]
  if (!before) return
  learnerStore.update((s) => ({ ...s, vocabulary: { ...s.vocabulary, [key]: { ...before, ...change } } }))
  try {
    // An empty section clears it on the server.
    await patchVocabularyTerm(before.term, { ...change, section: change.section === undefined ? undefined : (change.section ?? '') })
  } catch {
    learnerStore.update((s) => (s.vocabulary[key] ? { ...s, vocabulary: { ...s.vocabulary, [key]: before } } : s))
    notify('단어장을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.')
  }
}

/** Compressed upload of a picture for a note. Resolves to the new image, or null (with a notice) on failure. */
export async function addVocabularyImage(term: string, image: Blob): Promise<VocabularyImage | null> {
  const key = termKey(term)
  try {
    const saved = await postVocabularyImage(learnerStore.getSnapshot().vocabulary[key]?.term ?? term, image)
    learnerStore.update((s) =>
      s.vocabulary[key]
        ? { ...s, vocabulary: { ...s.vocabulary, [key]: { ...s.vocabulary[key], images: [...s.vocabulary[key].images, saved] } } }
        : s,
    )
    return saved
  } catch (error) {
    const status = error instanceof LearnerApiError ? error.status : 0
    notify(
      status === 409
        ? '이미지는 노트당 3장, 전체 20MB까지 올릴 수 있습니다.'
        : '이미지를 올리지 못했습니다. 잠시 후 다시 시도해 주세요.',
    )
    return null
  }
}

export async function removeVocabularyImage(term: string, imageId: string): Promise<void> {
  const key = termKey(term)
  try {
    await deleteVocabularyImage(imageId)
    learnerStore.update((s) =>
      s.vocabulary[key]
        ? {
            ...s,
            vocabulary: {
              ...s.vocabulary,
              [key]: { ...s.vocabulary[key], images: s.vocabulary[key].images.filter((image) => image.id !== imageId) },
            },
          }
        : s,
    )
  } catch {
    notify('이미지를 지우지 못했습니다. 잠시 후 다시 시도해 주세요.')
  }
}

/** Remove a saved word. Optimistic; a failed delete brings it back. */
export async function removeVocabularyTerm(term: string): Promise<void> {
  const key = termKey(term)
  const before = learnerStore.getSnapshot().vocabulary[key]
  if (!before) return
  learnerStore.update((s) => {
    const { [key]: _removed, ...rest } = s.vocabulary
    return { ...s, vocabulary: rest }
  })
  try {
    await deleteVocabularyTerm(before.term)
  } catch {
    learnerStore.update((s) => ({ ...s, vocabulary: { ...s.vocabulary, [key]: before } }))
    notify('단어를 지우지 못했습니다. 잠시 후 다시 시도해 주세요.')
  }
}

/** Counts a graded answer in the page right away; the server gets it in the next batch. */
function countAnswerLocally(questionId: string, isCorrect: boolean): void {
  const now = new Date().toISOString()
  learnerStore.update((s) => {
    const before = s.stats[questionId]
    const stats = {
      attempts: (before?.attempts ?? 0) + 1,
      wrong: (before?.wrong ?? 0) + (isCorrect ? 0 : 1),
      streak: isCorrect ? 0 : (before?.streak ?? 0) + 1,
      lastWrongAt: isCorrect ? (before?.lastWrongAt ?? null) : now,
    }
    const mark = s.marks[questionId]
    // Every wrong answer adds a marker (up to the maximum), as the server does.
    const marks = isCorrect
      ? s.marks
      : {
          ...s.marks,
          [questionId]: mark
            ? { ...mark, count: Math.min(mark.count + 1, s.maxMarkCount) }
            : { markedAt: now, source: 'auto' as const, count: 1 },
        }
    return { ...s, stats: { ...s.stats, [questionId]: stats }, marks }
  })
}

function countOxAnswerLocally(statementKey: string, isCorrect: boolean): void {
  const before = learnerStore.getSnapshot().oxStats[statementKey]
  recordOxStats(statementKey, {
    attempts: (before?.attempts ?? 0) + 1,
    wrong: (before?.wrong ?? 0) + (isCorrect ? 0 : 1),
    lastAttemptAt: new Date().toISOString(),
  })
}

/**
 * Grade one answer against the answer key in the browser and count it; the server receives it in a batch.
 * Falls back to grading on the server when the key could not be loaded. Throws when neither works.
 */
export async function submitAttempt(
  questionId: string,
  selectedIndex: number,
): Promise<{ check: AnswerCheckResponse; autoMarked: boolean }> {
  let check: AnswerCheckResponse | null = null
  try {
    check = gradeChoice(await loadAnswerKey(), questionId, selectedIndex)
  } catch {
    check = null
  }
  if (!check) return submitAttemptOnServer(questionId, selectedIndex)

  countAnswerLocally(questionId, check.is_correct)
  enqueueAttempt({ kind: 'question', id: crypto.randomUUID(), question_id: questionId, selected_index: selectedIndex })
  return { check, autoMarked: !check.is_correct }
}

/** The earlier path: the server grades and counts in one request. */
async function submitAttemptOnServer(
  questionId: string,
  selectedIndex: number,
): Promise<{ check: AnswerCheckResponse; autoMarked: boolean }> {
  const result = await postAttempt(questionId, selectedIndex)
  learnerStore.update((s) => ({
    ...s,
    stats: { ...s.stats, [questionId]: result.stats },
    marks: result.mark ? { ...s.marks, [questionId]: result.mark } : s.marks,
  }))
  return { check: result.check, autoMarked: result.autoMarked }
}

/**
 * Grade one O/X answer against the key in the browser and count it; the server receives it in a batch.
 * Throws when the answer key cannot be loaded.
 */
export async function submitOxAnswer(
  questionId: string,
  statementIndex: number,
  answer: 'O' | 'X',
): Promise<{ isTrue: boolean; isCorrect: boolean }> {
  const statementKey = `${questionId}#${statementIndex}`
  const isTrue = (await loadAnswerKey()).ox[statementKey]
  if (isTrue === undefined) throw new Error('unknown O/X statement')
  const isCorrect = (answer === 'O') === isTrue
  countOxAnswerLocally(statementKey, isCorrect)
  enqueueAttempt({
    kind: 'ox',
    id: crypto.randomUUID(),
    question_id: questionId,
    statement_index: statementIndex,
    answer,
  })
  return { isTrue, isCorrect }
}

/** Store the new answer counts of an O/X statement (the server returns them with the verdict). */
export function recordOxStats(statementKey: string, stats: OxStats): void {
  learnerStore.update((s) => ({ ...s, oxStats: { ...s.oxStats, [statementKey]: stats } }))
}

/** Save a question's review box: shown at once, sent with the next batch of answers. */
export function saveReviewState(questionId: string, state: ReviewState): void {
  learnerStore.update((s) => ({ ...s, review: { ...s.review, [questionId]: state } }))
  enqueueReview(questionId, fromReview(state))
}

/** Grade + record a whole mini test on the server. Throws on failure (nothing is recorded then). */
export async function submitMiniTest(
  scopeLabel: string,
  answers: { questionId: string; selectedIndex: number }[],
): Promise<{ record: MiniTestRecord; autoMarkedIds: string[] }> {
  const result = await postMiniTest(scopeLabel, answers)
  learnerStore.update((s) => ({
    ...s,
    stats: { ...s.stats, ...result.stats },
    marks: { ...s.marks, ...result.marks },
    history: [result.record, ...s.history].slice(0, 100),
  }))
  return { record: result.record, autoMarkedIds: result.autoMarkedIds }
}
