import { useState } from 'react'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { useQuestionPages } from '@/lib/use-question-pages'

const MAX_PAGE_LENGTH = 50

type QuestionPageMemoProps = {
  questionId: string
  /** Width etc. of the field; it is 12rem wide unless this says otherwise. */
  className?: string
}

/** A field for the textbook page note of one question (any text); saves on blur or Enter, empty removes the note. Its height can be dragged taller. */
export function QuestionPageMemo({ questionId, className }: QuestionPageMemoProps) {
  const { pages, setPage } = useQuestionPages()
  const saved = pages[questionId] ?? null
  const [draft, setDraft] = useState<string | null>(null) // null: show the saved page
  const text = draft ?? saved ?? ''

  function commit() {
    const page = text.trim()
    void setPage(questionId, page === '' ? null : page)
    setDraft(null)
  }

  return (
    <Textarea
      rows={3}
      maxLength={MAX_PAGE_LENGTH}
      aria-label="교재 페이지 메모"
      placeholder="페이지 메모"
      className={cn('field-sizing-fixed min-h-20 w-48 max-w-full resize-y', className)}
      value={text}
      onChange={(e) => setDraft(e.target.value.replace(/\n/g, ' '))}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault() // one line of text: Enter saves instead of breaking the line
          e.currentTarget.blur()
        }
        if (e.key === 'Escape') setDraft(null)
      }}
    />
  )
}
