import { useMemo, useSyncExternalStore } from 'react'
import { setQuestionPage } from '@/lib/learner-actions'
import { learnerStore } from '@/lib/learner-state.store'

/** The learner's per-question textbook page notes (문제별 메모). */
export function useQuestionPages() {
  const pages = useSyncExternalStore(learnerStore.subscribe, () => learnerStore.getSnapshot().pages)
  return useMemo(() => ({ pages, setPage: setQuestionPage }), [pages])
}
