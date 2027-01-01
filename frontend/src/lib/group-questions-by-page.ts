import type { QuestionPageMap } from '@/types/learner.types'
import type { QuestionPublic } from '@/types/question.types'

export type PageGroup = { page: string; questions: QuestionPublic[] }

const collator = new Intl.Collator('ko', { numeric: true })

/** Natural order: notes starting with a number come first by that number ("2" < "12-15" < "30"), the rest by text. */
export function comparePageNotes(a: string, b: string): number {
  const aLeading = /^\D{0,3}?(\d+)/.exec(a)
  const bLeading = /^\D{0,3}?(\d+)/.exec(b)
  const aNumeric = /^(?:p\.?\s*)?\d/i.test(a) && aLeading
  const bNumeric = /^(?:p\.?\s*)?\d/i.test(b) && bLeading
  if (aNumeric && bNumeric) return Number(aLeading[1]) - Number(bLeading[1]) || collator.compare(a, b)
  if (aNumeric) return -1
  if (bNumeric) return 1
  return collator.compare(a, b)
}

/** Questions with a page note, grouped by identical note text in natural order; inside a group they keep the bank order. */
export function groupQuestionsByPage(questions: QuestionPublic[], pages: QuestionPageMap): PageGroup[] {
  const groups = new Map<string, QuestionPublic[]>()
  for (const question of questions) {
    const page = pages[question.id]
    if (page === undefined) continue
    groups.set(page, [...(groups.get(page) ?? []), question])
  }
  return [...groups.entries()]
    .sort(([a], [b]) => comparePageNotes(a, b))
    .map(([page, items]) => ({ page, questions: items }))
}
