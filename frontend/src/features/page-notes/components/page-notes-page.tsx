import { useMemo } from 'react'
import { QuestionListRow } from '@/components/question-list-row'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { groupQuestionsByPage } from '@/lib/group-questions-by-page'
import { useQuestionBank } from '@/lib/use-question-bank'
import { useQuestionMarks } from '@/lib/use-question-marks'
import { useQuestionPages } from '@/lib/use-question-pages'
import { useQuestionStats } from '@/lib/use-question-stats'

/** 교재 페이지: the questions the learner noted a textbook page for, grouped by page. */
export function PageNotesPage() {
  const { questions, isLoading, error } = useQuestionBank()
  const { pages } = useQuestionPages()
  const { marks } = useQuestionMarks()
  const stats = useQuestionStats()

  const groups = useMemo(() => groupQuestionsByPage(questions, pages), [questions, pages])
  const total = groups.reduce((sum, group) => sum + group.questions.length, 0)

  if (error) return <p className="text-sm text-red-500">{error}</p>

  return (
    <Card className="w-full max-w-3xl">
      <CardHeader>
        <CardTitle>교재 페이지 메모별 문제 ({total})</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {isLoading ? (
          <p className="py-6 text-center text-sm text-muted-foreground">불러오는 중...</p>
        ) : groups.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            아직 페이지를 적어 둔 문제가 없습니다. 문제 목록이나 학습 화면의 페이지 메모 칸에 페이지 번호(예: 30, 12-15)나 단원명을 입력해 보세요.
          </p>
        ) : (
          groups.map((group) => (
            <section key={group.page} aria-labelledby={`page-${group.page}`}>
              <h2 id={`page-${group.page}`} className="border-b pb-1 text-sm font-semibold whitespace-pre-line">
                {group.page} <span className="font-normal text-muted-foreground">({group.questions.length}문제)</span>
              </h2>
              <ul>
                {group.questions.map((question) => (
                  <QuestionListRow key={question.id} question={question} stats={stats[question.id]} mark={marks[question.id]} />
                ))}
              </ul>
            </section>
          ))
        )}
      </CardContent>
    </Card>
  )
}
