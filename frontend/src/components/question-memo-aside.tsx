import type { ReactNode } from 'react'
import { QuestionPageMemo } from '@/components/question-page-memo'
import { Card, CardContent } from '@/components/ui/card'
import { useAppSettings } from '@/lib/app-settings.store'

type QuestionWithMemoProps = {
  questionId: string
  /** The question card. */
  children: ReactNode
}

/** A question card with, when the setting is on, a page-memo card to its right (below it on a narrow screen). */
export function QuestionWithMemo({ questionId, children }: QuestionWithMemoProps) {
  const { showMemoCard } = useAppSettings()
  if (!showMemoCard) return <>{children}</>

  return (
    <div className="flex w-full flex-col gap-3 md:flex-row md:items-start">
      <div className="min-w-0 flex-1">{children}</div>
      <Card size="sm" className="w-full md:sticky md:top-4 md:w-56 md:shrink-0">
        <CardContent>
          <QuestionPageMemo questionId={questionId} className="w-full" />
        </CardContent>
      </Card>
    </div>
  )
}
