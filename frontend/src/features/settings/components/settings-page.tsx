import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { updateAppSettings, useAppSettings } from '@/lib/app-settings.store'

/** 설정: display options kept on this device. */
export function SettingsPage() {
  const { showMemoCard } = useAppSettings()

  return (
    <Card className="w-full max-w-xl">
      <CardHeader>
        <CardTitle>설정</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-1">
        <label className="flex min-h-10 items-center gap-2 text-sm md:min-h-0">
          <input
            type="checkbox"
            checked={showMemoCard}
            onChange={(e) => updateAppSettings({ showMemoCard: e.target.checked })}
          />
          메모 기록 칸 표시
        </label>
        <p className="text-xs text-muted-foreground">
          학습 화면에서 문제 카드 옆(좁은 화면에서는 아래)에 교재 페이지를 적는 메모 카드를 띄웁니다. 끄면 학습 화면에는
          메모 입력이 나오지 않습니다. 문제 목록 등 다른 화면의 메모 입력은 이 설정과 관계없습니다.
        </p>
      </CardContent>
    </Card>
  )
}
