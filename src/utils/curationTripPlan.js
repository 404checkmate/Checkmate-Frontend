import { saveActiveTripPlan, clearActiveTripPlan } from '@/utils/tripPlanContextStorage'

/** 큐레이션 저장으로 만든 플랜 표시 — 날짜는 사용자가 고른 게 아니라 기본값이다 */
const CURATION_PLAN_SOURCE = 'curation'

const CURATION_TRIP_DAYS = 7

function toLocalYmd(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** 큐레이션으로 만드는 여행의 기본 기간: 오늘부터 7일 뒤까지 (현지 날짜) */
export function buildCurationTripWindow(now = new Date()) {
  const end = new Date(now)
  end.setDate(end.getDate() + CURATION_TRIP_DAYS)
  return { tripStart: toLocalYmd(now), tripEnd: toLocalYmd(end) }
}

/**
 * 큐레이션에서 저장을 누를 때 여행 플랜을 그 나라로 맞춘다.
 *
 * 플랜을 그대로 두면 예전에 검색한 여행지·날짜가 체크리스트 제목에 나오고,
 * 로그인 뒤에는 그 예전 여행지로 여행이 만들어졌다.
 * 도시 정보가 없는 나라(dest 없음)는 예전 플랜을 지워서 섞이지 않게 한다.
 *
 * @param {{ country: string, countryCode: string, city: string, iata: string } | null} dest
 */
export function syncCurationTripPlan(dest) {
  if (!dest?.countryCode) {
    clearActiveTripPlan()
    return
  }
  const { tripStart, tripEnd } = buildCurationTripWindow()
  saveActiveTripPlan({
    destination: {
      iata: dest.iata,
      city: dest.city,
      country: dest.country,
      countryCode: dest.countryCode,
    },
    tripStartDate: tripStart,
    tripEndDate: tripEnd,
    source: CURATION_PLAN_SOURCE,
  })
}
