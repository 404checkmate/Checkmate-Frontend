import { apiClient } from '@/api/client'
import { filenameFromDisposition } from '@/utils/downloadBlob'

/**
 * 관리자 대시보드 지표 API — 백엔드 `admin-metrics` 모듈.
 * 모든 엔드포인트는 ADMIN_EMAILS 허용 목록 가드(403)로 보호된다.
 * from/to: 'YYYY-MM-DD' (생략 시 백엔드 기본 최근 30일)
 */

function rangeParams(range) {
  const params = {}
  if (range?.from) params.from = range.from
  if (range?.to) params.to = range.to
  return params
}

/** 쿼리 1+2. 일별 핵심 퍼널 (방문/탐색/항목선택/저장/로그인/여행생성 + 전환율) */
export async function fetchFunnel(range) {
  const res = await apiClient.get('/admin/metrics/funnel', { params: rangeParams(range) })
  return res.data
}

/** 쿼리 3. 신규/누적 로그인 유저 */
export async function fetchLogins(range) {
  const res = await apiClient.get('/admin/metrics/logins', { params: rangeParams(range) })
  return res.data
}

/**
 * 쿼리 4. 유입 채널별 세션 — referrer 를 매체 단위로 정규화한 뒤 집계.
 * `{ summary: [{channel, sessions, share_pct}],
 *    daily: [{day, channel, sessions}],          // 상위 6개 채널 + '기타'
 *    referrers: [{channel, source, sessions}] }` // 채널별 원본 URL TOP5 (드릴다운)
 */
export async function fetchChannels(range) {
  const res = await apiClient.get('/admin/metrics/channels', { params: rangeParams(range) })
  return res.data
}

/** 쿼리 7. 목적지 탐색수 vs 아티클 보유 (전체 기간) */
export async function fetchContentGap() {
  const res = await apiClient.get('/admin/metrics/content-gap')
  return res.data
}

/** 쿼리 8. 가입 코호트별 D1/D7 리텐션 */
export async function fetchRetention(range) {
  const res = await apiClient.get('/admin/metrics/retention', { params: rangeParams(range) })
  return res.data
}

/** 쿼리 9. 저장 유저 vs 비저장 유저 재방문율 (전체 기간) */
export async function fetchSaveRetention() {
  const res = await apiClient.get('/admin/metrics/save-retention')
  return res.data
}

/** 쿼리 10. 게스트 프리뷰 퍼널 */
export async function fetchGuestPreview(range) {
  const res = await apiClient.get('/admin/metrics/guest-preview', { params: rangeParams(range) })
  return res.data
}

/** 쿼리 11. 여행 스타일 테스트 퍼널 (진입→시작→완료→공유/체크리스트) */
export async function fetchTravelTest(range) {
  const res = await apiClient.get('/admin/metrics/travel-test', { params: rangeParams(range) })
  return res.data
}

/** 쿼리 12. 여행 스타일 테스트 결과 유형 분포 */
export async function fetchTravelTestTypes(range) {
  const res = await apiClient.get('/admin/metrics/travel-test-types', { params: rangeParams(range) })
  return res.data
}

/** 쿼리 13. 친구·협업 퍼널 (초대→수락 일별 이벤트 수) */
export async function fetchCollab(range) {
  const res = await apiClient.get('/admin/metrics/collab', { params: rangeParams(range) })
  return res.data
}

/** 쿼리 14. 광고 타겟 항목 — 탐색 선택 점유율 + 저장 유저수 + 광고 매칭 분류 */
export async function fetchAdTargeting(range) {
  const res = await apiClient.get('/admin/metrics/ad-targeting', { params: rangeParams(range) })
  return res.data
}

/** 쿼리 15. 제휴 클릭 지표 — 일별/provider별/항목TOP + 탐색·저장 세션 중 클릭 비율 */
export async function fetchAffiliateClicks(range) {
  const res = await apiClient.get('/admin/metrics/affiliate-clicks', { params: rangeParams(range) })
  return res.data
}

/** 내보내기 가능한 데이터셋 목록 `[{ key, label }]` */
export async function fetchExportDatasets() {
  const res = await apiClient.get('/admin/metrics/export/datasets')
  return res.data
}

/**
 * 대시보드 지표를 파일로 내려받는다.
 * @param range  { from, to }
 * @param format 'csv' | 'json'
 * @param dataset 'all' 또는 데이터셋 key
 * @returns { blob, filename }
 */
export async function downloadMetricsExport(range, { format = 'csv', dataset = 'all' } = {}) {
  const res = await apiClient.get('/admin/metrics/export', {
    params: { ...rangeParams(range), format, dataset },
    responseType: 'blob',
  })
  const suffix = dataset === 'all' ? '' : `-${dataset.replace(/_/g, '-')}`
  const fallback = `checkmate-metrics${suffix}_${range?.from ?? ''}_${range?.to ?? ''}.${format}`
  return {
    blob: res.data,
    filename: filenameFromDisposition(res.headers?.['content-disposition']) || fallback,
  }
}

/**
 * blob 응답에서는 에러 본문도 Blob 이라 err.response.data.error.message 가 잡히지 않는다.
 * 서버가 내려준 JSON 에러를 되살려 메시지를 꺼낸다.
 */
export async function readBlobErrorMessage(err) {
  const data = err?.response?.data
  if (!(data instanceof Blob)) return null
  try {
    const parsed = JSON.parse(await data.text())
    return parsed?.error?.message || parsed?.message || null
  } catch {
    return null
  }
}
