/**
 * 관리자 대시보드 공용 포맷·날짜·색상 유틸.
 * 화면 컴포넌트가 아니라 값 계산만 담당한다.
 */

/** 서비스 지표 수집 시작 시점 — '전체' 프리셋의 from */
export const SERVICE_EPOCH = '2026-01-01'

export const PRESETS = [
  { key: '7d', label: '최근 7일', days: 7 },
  { key: '30d', label: '최근 30일', days: 30 },
  { key: '90d', label: '최근 90일', days: 90 },
  { key: 'all', label: '전체', days: null },
]

/**
 * 로컬(KST) 기준 날짜 문자열.
 * toISOString() 은 UTC 라 KST 오전 9시 이전에는 '오늘'이 어제로 잡혀
 * 당일 데이터가 통째로 빠지는 문제가 있었다.
 */
export function toDateStr(d) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/** 'YYYY-MM-DD' → 로컬 자정 Date (타임존에 따라 하루 밀리지 않게 명시 파싱) */
export function parseDateStr(s) {
  const [y, m, d] = String(s).split('-').map(Number)
  return new Date(y, (m ?? 1) - 1, d ?? 1)
}

export function rangeFromPreset(preset) {
  const to = toDateStr(new Date())
  if (preset.days == null) return { from: SERVICE_EPOCH, to }
  const from = toDateStr(new Date(Date.now() - (preset.days - 1) * 86_400_000))
  return { from, to }
}

/** 선택 기간 바로 앞의 같은 길이 구간 — 증감 비교의 기준 */
export function previousRange(range) {
  const from = parseDateStr(range.from)
  const to = parseDateStr(range.to)
  const days = Math.round((to - from) / 86_400_000) + 1
  const prevTo = new Date(from.getTime() - 86_400_000)
  const prevFrom = new Date(prevTo.getTime() - (days - 1) * 86_400_000)
  return { from: toDateStr(prevFrom), to: toDateStr(prevTo) }
}

export const PCT = (v) => (v == null ? '—' : `${v}%`)
export const NUM = (v) => (v == null ? '—' : Number(v).toLocaleString('ko-KR'))

/** 합계 대비 비율(%) — 분모 0이면 null */
export function ratioPct(numerator, denominator) {
  if (!denominator) return null
  return Math.round((1000 * numerator) / denominator) / 10
}

/** 증감률(%) — 이전 값이 없거나 0이면 null(표시 생략) */
export function deltaPct(current, previous) {
  if (previous == null || previous === 0 || current == null) return null
  return Math.round((1000 * (current - previous)) / previous) / 10
}

/** 일별 행 배열에서 한 컬럼을 더한다 */
export function sumOf(rows, key) {
  return (rows ?? []).reduce((acc, r) => acc + (Number(r[key]) || 0), 0)
}

/**
 * 차트 색상 토큰 — 퍼널 단계와 의미(성공/이탈)를 화면 전체에서 일관되게 쓰기 위한 단일 출처.
 * 같은 역할의 계열은 어느 차트에 있든 같은 색이어야 눈이 학습한다.
 */
export const C = {
  entry: '#94a3b8',   // 진입/방문 — 아직 아무 의도 없음
  explore: '#0ea5e9', // 탐색/시작
  engage: '#8b5cf6',  // 능동 행동(항목선택/완료)
  intent: '#f59e0b',  // 의도 표명(저장시도/공유/초대)
  success: '#10b981', // 최종 성공(저장/합류/체크리스트)
  danger: '#ef4444',  // 이탈/거절
  brand: '#0d9488',   // 제휴·광고 매칭
  muted: '#cbd5e1',   // 매칭 없음
  grid: '#f1f5f9',    // 격자선
}

/** 좁은 폭(부가 퍼널 3열)에서도 계열을 식별할 수 있는 축소 범례 */
export const MINI_LEGEND = { iconSize: 8, wrapperStyle: { fontSize: 10, lineHeight: '14px' } }
