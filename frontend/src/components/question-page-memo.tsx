import { useState } from 'react'
import { Input } from '@/components/ui/input'
import { useQuestionPages } from '@/lib/use-question-pages'

const MAX_PAGE_LENGTH = 50

/** A small field for the textbook page note of one question (any text); saves on blur or Enter, empty removes the note. */
export function QuestionPageMemo({ questionId }: { questionId: string }) {
  const { pages, setPage } = useQuestionPages()
  const saved = pages[questionId] ?? null
  const [draft, setDraft] = useState<string | null>(null) // null: show the saved page
  const text = draft ?? (saved === null ? '' : String(saved))

  function commit() {
    const page = text.trim()
    void setPage(questionId, page === '' ? null : page)
    setDraft(null)
  }

  return (
    <label className="flex items-center gap-1 text-xs text-muted-foreground">
      교재 p.
      <Input
        type="text"
        maxLength={MAX_PAGE_LENGTH}
        aria-label="교재 페이지 메모"
        placeholder="-"
        className="h-10 w-28 px-1.5 md:h-7"
        value={text}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') setDraft(null)
        }}
      />
    </label>
  )
}
