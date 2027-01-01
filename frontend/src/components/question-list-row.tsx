import { Badge } from '@/components/ui/badge'
import { QuestionChoiceReadout } from '@/components/question-choice-readout'
import { QuestionPageMemo } from '@/components/question-page-memo'
import { QuestionMarkerBox } from '@/components/question-marker-box'
import { QuestionStem } from '@/components/question-stem'
import { previewStem } from '@/lib/question-preview'
import { getQuestionSection } from '@/lib/question-section'
import { useAutoMarkStreak } from '@/lib/use-question-stats'
import type { QuestionMark, QuestionStats } from '@/types/learner.types'
import type { QuestionPublic } from '@/types/question.types'

type QuestionListRowProps = {
  question: QuestionPublic
  stats: QuestionStats | undefined
  mark?: QuestionMark
  /** Show the whole stem and every choice instead of a one-line preview. */
  expanded?: boolean
}

export function QuestionListRow({ question, stats, mark, expanded = false }: QuestionListRowProps) {
  const streak = stats?.streak ?? 0
  const autoMarkStreak = useAutoMarkStreak()

  return (
    <li data-question-id={question.id} className="border-b py-2 last:border-b-0">
      <div className="flex items-start gap-1">
        <a
          href={`#/practice/${question.id}`}
          className="flex min-w-0 flex-1 flex-col gap-0.5 rounded-md px-1 py-0.5 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <span className="text-xs text-muted-foreground">
            {question.year}년 {question.round}회 {question.number}번 · {getQuestionSection(question)}
          </span>
          {!expanded && <span className="line-clamp-2 text-sm">{previewStem(question)}</span>}
        </a>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <QuestionMarkerBox questionId={question.id} />
          <QuestionPageMemo questionId={question.id} />
          {stats && stats.attempts > 0 && <Badge variant="outline">풀이 {stats.attempts}회</Badge>}
          {stats && stats.wrong > 0 && <Badge variant="secondary">오답 {stats.wrong}회</Badge>}
          {streak >= autoMarkStreak && <Badge variant="destructive">연속 {streak}회 오답</Badge>}
          {mark?.source === 'auto' && <Badge variant="outline">자동 마킹</Badge>}
        </div>
      </div>
      {expanded && (
        <div className="mt-1 flex flex-col gap-3 pl-1 pb-2 md:pl-8">
          <QuestionStem stem={question.stem} imageUrl={question.image_url} />
          <QuestionChoiceReadout choices={question.choices} questionId={question.id} />
        </div>
      )}
    </li>
  )
}
