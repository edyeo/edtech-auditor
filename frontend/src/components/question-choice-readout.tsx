import { ChoiceMarkerBox } from '@/components/choice-marker-box'
import { HighlightedText } from '@/components/highlighted-text'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

type QuestionChoiceReadoutProps = {
  choices: string[]
  /** Choice to emphasise among the others; omit for a plain list. */
  highlightIndex?: number | null
  highlightLabel?: string
  /** When given, every choice carries its own marker box. */
  questionId?: string
}

/** Every choice of a question as a read-only numbered list. */
export function QuestionChoiceReadout({
  choices,
  highlightIndex = null,
  highlightLabel,
  questionId,
}: QuestionChoiceReadoutProps) {
  return (
    <ol className="flex flex-col gap-1.5">
      {choices.map((choice, index) => (
        <li
          key={index}
          className={cn(
            // On a phone the marker box goes under the text (right-aligned) so the text keeps the full width.
            'flex flex-col gap-1 rounded-md border px-3 py-2 text-base md:flex-row md:items-start md:gap-2 md:text-sm',
            index === highlightIndex ? 'border-primary bg-accent' : 'border-border',
          )}
        >
          <div className="flex min-w-0 flex-1 items-start gap-2">
            <span className="font-medium text-muted-foreground">{index + 1}.</span>
            <span data-term-source className="min-w-0 flex-1">
              {choice ? <HighlightedText text={choice} /> : '그림 참고'}
            </span>
            {index === highlightIndex && highlightLabel && <Badge variant="secondary">{highlightLabel}</Badge>}
          </div>
          {questionId && (
            <div className="-mb-1 self-end md:mb-0 md:self-auto">
              <ChoiceMarkerBox questionId={questionId} choiceIndex={index} />
            </div>
          )}
        </li>
      ))}
    </ol>
  )
}
