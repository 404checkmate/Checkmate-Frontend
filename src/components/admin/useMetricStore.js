import { useCallback, useEffect, useRef, useState } from 'react'
import {
  fetchFunnel,
  fetchLogins,
  fetchChannels,
  fetchContentGap,
  fetchRetention,
  fetchSaveRetention,
  fetchGuestPreview,
  fetchTravelTest,
  fetchTravelTestTypes,
  fetchCollab,
  fetchAdTargeting,
  fetchAffiliateClicks,
} from '@/api/admin'
import { previousRange } from '@/components/admin/metricsFormat'

/**
 * 데이터셋 key → fetch 함수.
 * `*Prev` 는 증감 비교용으로 직전 동일 길이 기간을 조회한다.
 * contentGap / saveRetention 은 기간 파라미터를 받지 않는 전체 기간 누적값.
 */
const FETCHERS = {
  funnel: (r) => fetchFunnel(r),
  funnelPrev: (r) => fetchFunnel(previousRange(r)),
  logins: (r) => fetchLogins(r),
  loginsPrev: (r) => fetchLogins(previousRange(r)),
  channels: (r) => fetchChannels(r),
  contentGap: () => fetchContentGap(),
  retention: (r) => fetchRetention(r),
  saveRetention: () => fetchSaveRetention(),
  guestPreview: (r) => fetchGuestPreview(r),
  travelTest: (r) => fetchTravelTest(r),
  travelTestTypes: (r) => fetchTravelTestTypes(r),
  collab: (r) => fetchCollab(r),
  adTargeting: (r) => fetchAdTargeting(r),
  affiliateClicks: (r) => fetchAffiliateClicks(r),
}

/** 요약 스트립은 탭과 무관하게 항상 필요하다 */
export const ALWAYS_KEYS = ['funnel', 'funnelPrev', 'logins', 'loginsPrev']

export const TABS = [
  // travelTest 는 공유 바이럴 카드용 — 유입 채널이 놓치는 유입 경로라 개요에 함께 둔다
  { key: 'overview', label: '개요', datasets: ['funnel', 'logins', 'channels', 'travelTest'] },
  {
    key: 'funnel',
    label: '퍼널',
    datasets: ['funnel', 'guestPreview', 'travelTest', 'travelTestTypes', 'collab'],
  },
  { key: 'retention', label: '리텐션', datasets: ['retention', 'saveRetention'] },
  { key: 'revenue', label: '수익화', datasets: ['adTargeting', 'affiliateClicks'] },
  { key: 'content', label: '콘텐츠', datasets: ['contentGap'] },
]

export function tabByKey(key) {
  return TABS.find((t) => t.key === key) ?? TABS[0]
}

function errorMessageOf(err) {
  if (err?.response?.status === 403) return '관리자 권한이 없습니다.'
  return err?.response?.data?.error?.message || err?.message || '조회에 실패했습니다.'
}

/**
 * 데이터셋 단위 저장소.
 * 기존 Promise.all 12개 일괄 호출은 하나만 실패해도 화면 전체가 비었고,
 * 화면 아래 지표까지 초기에 모두 받아왔다. 이제 탭이 요구하는 것만 받고
 * 실패도 그 데이터셋 카드에만 표시한다.
 */
export function useMetricStore(range) {
  const rangeKey = `${range.from}~${range.to}`
  const [store, setStore] = useState({ rangeKey, data: {}, errors: {}, loading: {} })
  const inflight = useRef(new Set())

  // 기간이 바뀌면 이전 기간의 캐시는 전부 폐기
  useEffect(() => {
    inflight.current = new Set()
    setStore({ rangeKey, data: {}, errors: {}, loading: {} })
  }, [rangeKey])

  const request = useCallback(
    (keys, { force = false } = {}) => {
      for (const key of keys) {
        const id = `${rangeKey}:${key}`
        if (force) inflight.current.delete(id)
        else if (inflight.current.has(id)) continue
        inflight.current.add(id)

        // 응답이 돌아왔을 때 기간이 이미 바뀌었다면 버린다
        const stillCurrent = (s) => s.rangeKey === rangeKey

        setStore((s) =>
          stillCurrent(s)
            ? { ...s, loading: { ...s.loading, [key]: true }, errors: { ...s.errors, [key]: undefined } }
            : s,
        )
        FETCHERS[key](range)
          .then((value) =>
            setStore((s) =>
              stillCurrent(s)
                ? { ...s, data: { ...s.data, [key]: value }, loading: { ...s.loading, [key]: false } }
                : s,
            ),
          )
          .catch((err) =>
            setStore((s) =>
              stillCurrent(s)
                ? {
                    ...s,
                    errors: { ...s.errors, [key]: errorMessageOf(err) },
                    loading: { ...s.loading, [key]: false },
                  }
                : s,
            ),
          )
      }
    },
    [range, rangeKey],
  )

  return { ...store, request }
}
