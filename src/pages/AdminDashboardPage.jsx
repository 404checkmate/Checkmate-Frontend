import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { getMe } from '@/api/auth'
import {
  NUM,
  PRESETS,
  deltaPct,
  previousRange,
  rangeFromPreset,
  sumOf,
} from '@/components/admin/metricsFormat'
import { ALWAYS_KEYS, TABS, tabByKey, useMetricStore } from '@/components/admin/useMetricStore'
import { ExportButtons, KpiCard, RangePicker } from '@/components/admin/MetricPrimitives'
import OverviewTab from '@/components/admin/tabs/OverviewTab'
import FunnelTab from '@/components/admin/tabs/FunnelTab'
import RetentionTab from '@/components/admin/tabs/RetentionTab'
import RevenueTab from '@/components/admin/tabs/RevenueTab'
import ContentTab from '@/components/admin/tabs/ContentTab'

const PAGE_BG = {
  background: 'linear-gradient(180deg, #F8FAFC 0%, #F1F5F9 100%)',
}

const TAB_COMPONENTS = {
  overview: OverviewTab,
  funnel: FunnelTab,
  retention: RetentionTab,
  revenue: RevenueTab,
  content: ContentTab,
}

/**
 * 스크럼 대시보드 셸 — 권한 확인, 기간, 탭 전환, 요약 스트립만 담당한다.
 * 각 탭의 카드 구성은 `components/admin/tabs/*` 에, 공용 UI 는 `MetricPrimitives` 에 있다.
 */
export default function AdminDashboardPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [authState, setAuthState] = useState('checking') // checking | allowed | denied
  const [range, setRange] = useState(() => rangeFromPreset(PRESETS[1]))

  const tabParam = searchParams.get('tab')
  const activeTab = TABS.some((t) => t.key === tabParam) ? tabParam : TABS[0].key
  const setActiveTab = (key) => {
    const next = new URLSearchParams(searchParams)
    next.set('tab', key)
    setSearchParams(next, { replace: true })
  }

  const { data, errors, loading, request } = useMetricStore(range)

  // 관리자 여부 확인 — 백엔드 가드가 최종 방어선이고, 여기는 UX용 사전 차단
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const me = await getMe()
        if (cancelled) return
        setAuthState(me?.isAdmin ? 'allowed' : 'denied')
      } catch {
        if (!cancelled) setAuthState('denied')
      }
    })()
    return () => { cancelled = true }
  }, [])

  // 요약 스트립 + 현재 탭이 필요로 하는 데이터셋만 요청 (이미 받은 건 재요청하지 않음)
  useEffect(() => {
    if (authState !== 'allowed') return
    request([...ALWAYS_KEYS, ...tabByKey(activeTab).datasets])
  }, [authState, activeTab, request])

  const stateOf = useCallback(
    (...keys) => ({
      loading: keys.some((k) => loading[k]) && keys.every((k) => data[k] === undefined),
      error: keys.map((k) => errors[k]).find(Boolean),
      onRetry: () => request(keys, { force: true }),
    }),
    [loading, errors, data, request],
  )

  const refreshAll = useCallback(() => {
    request([...ALWAYS_KEYS, ...tabByKey(activeTab).datasets], { force: true })
  }, [activeTab, request])

  // 요약 스트립 — 규모 지표 4종 + 직전 동일 기간 대비 증감
  const summary = useMemo(() => {
    const cur = data.funnel ?? []
    const prev = data.funnelPrev ?? []
    const curLogins = sumOf(data.logins, 'new_logins')
    const prevLogins = sumOf(data.loginsPrev, 'new_logins')
    return [
      {
        label: '방문 세션',
        value: sumOf(cur, 'visited'),
        delta: deltaPct(sumOf(cur, 'visited'), sumOf(prev, 'visited')),
      },
      {
        label: '탐색 세션',
        value: sumOf(cur, 'explored'),
        delta: deltaPct(sumOf(cur, 'explored'), sumOf(prev, 'explored')),
      },
      {
        label: '실제 저장',
        value: sumOf(cur, 'saved'),
        delta: deltaPct(sumOf(cur, 'saved'), sumOf(prev, 'saved')),
        sub: 'guide_archives',
      },
      {
        label: '신규 로그인',
        value: curLogins,
        delta: deltaPct(curLogins, prevLogins),
      },
    ]
  }, [data.funnel, data.funnelPrev, data.logins, data.loginsPrev])

  if (authState === 'checking') {
    return (
      <div className="flex min-h-screen items-center justify-center" style={PAGE_BG}>
        <p className="text-sm text-gray-500">권한 확인 중…</p>
      </div>
    )
  }

  if (authState === 'denied') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4" style={PAGE_BG}>
        <p className="text-sm font-semibold text-gray-700">관리자만 접근할 수 있는 페이지입니다.</p>
        <button
          type="button"
          onClick={() => navigate('/mypage')}
          className="rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-700"
        >
          마이페이지로 돌아가기
        </button>
      </div>
    )
  }

  const prev = previousRange(range)
  const anyLoading = Object.values(loading).some(Boolean)
  const ActiveTabView = TAB_COMPONENTS[activeTab] ?? OverviewTab

  return (
    <div className="min-h-screen pb-16" style={PAGE_BG}>
      <div className="mx-auto w-full max-w-7xl px-4 pt-6 md:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-extrabold text-gray-900 md:text-2xl">스크럼 대시보드</h1>
            <p className="mt-0.5 text-xs text-gray-500">
              팀원/dev 제외 · 저장시도=이벤트(게스트 포함) · 실제저장=guide_archives(로그인만) · 60초 캐시
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={refreshAll}
              disabled={anyLoading}
              className="rounded-full border border-gray-200 bg-white px-3 py-1.5 text-sm font-semibold text-gray-600 transition hover:bg-gray-50 disabled:opacity-50"
            >
              {anyLoading ? '불러오는 중…' : '↻ 새로고침'}
            </button>
            <Link to="/mypage" className="text-sm font-semibold text-teal-700 hover:text-teal-900">
              ← 마이페이지
            </Link>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
          <RangePicker range={range} onChange={setRange} />
          <ExportButtons range={range} />
        </div>

        {/* 요약 스트립 — 탭과 무관하게 항상 노출되는 규모 지표 */}
        <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
          {summary.map((s) => (
            <KpiCard
              key={s.label}
              label={s.label}
              value={NUM(s.value)}
              sub={s.sub}
              delta={s.delta}
              emphasis
            />
          ))}
        </div>
        <p className="mt-1.5 text-[11px] text-gray-400">
          증감은 직전 동일 기간({prev.from} ~ {prev.to}) 대비
        </p>

        {/* 탭 — 현재 탭은 ?tab= 으로 URL 에 남아 북마크 가능 */}
        <div className="mt-5 flex flex-wrap gap-1 border-b border-gray-200">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
              className={`-mb-px rounded-t-lg border-b-2 px-4 py-2 text-sm font-bold transition ${
                activeTab === t.key
                  ? 'border-teal-600 text-teal-700'
                  : 'border-transparent text-gray-400 hover:text-gray-600'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <ActiveTabView data={data} stateOf={stateOf} />
      </div>
    </div>
  )
}
