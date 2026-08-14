import { useMemo } from 'react'
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  ComposedChart,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
} from 'recharts'
import { C, MINI_LEGEND, NUM, sumOf } from '@/components/admin/metricsFormat'
import { ChartCard, KpiCard, SectionBody } from '@/components/admin/MetricPrimitives'
import ChannelsCard from '@/components/admin/ChannelsCard'

export default function OverviewTab({ data, stateOf }) {
  const funnel = data.funnel ?? []
  const logins = data.logins ?? []
  const travelTest = data.travelTest ?? []

  /**
   * 공유 바이럴 — 공유한 세션 수 대비 공유 링크로 들어온 세션 수.
   * 이 유입은 유입 채널 표에서 direct/unknown 이나 자사 도메인 referrer 로 흩어져
   * 별도 채널로 잡히지 않는다. 즉 채널 분석이 바이럴 기여도를 구조적으로 놓친다.
   */
  const viral = useMemo(() => {
    const shared = sumOf(travelTest, 'shared')
    const inflow = sumOf(travelTest, 'shared_inflow')
    return {
      shared,
      inflow,
      multiple: shared > 0 ? Math.round((10 * inflow) / shared) / 10 : null,
    }
  }, [travelTest])

  return (
    <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
      <ChartCard
        title="일별 핵심 퍼널"
        note="방문 → 탐색 → 항목선택 → 저장시도(게스트 포함) → 실제저장"
        state={stateOf('funnel')}
      >
        <ResponsiveContainer>
          <LineChart data={funnel}>
            <CartesianGrid strokeDasharray="3 3" stroke={C.grid} />
            <XAxis dataKey="day" fontSize={11} tickFormatter={(d) => d.slice(5)} />
            <YAxis fontSize={11} allowDecimals={false} />
            <Tooltip />
            <Legend />
            <Line type="monotone" dataKey="visited" name="방문" stroke={C.entry} dot={false} />
            <Line type="monotone" dataKey="explored" name="탐색" stroke={C.explore} dot={false} />
            <Line type="monotone" dataKey="selected" name="항목선택" stroke={C.engage} dot={false} />
            <Line type="monotone" dataKey="saved_intent" name="저장시도" stroke={C.intent} strokeWidth={2} dot={false} />
            <Line type="monotone" dataKey="saved" name="실제저장" stroke={C.success} strokeWidth={2} strokeDasharray="4 2" dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard
        title="신규 로그인 + 누적"
        note="login_completed 최초 발생일 기준"
        state={stateOf('logins')}
      >
        <ResponsiveContainer>
          <ComposedChart data={logins}>
            <CartesianGrid strokeDasharray="3 3" stroke={C.grid} />
            <XAxis dataKey="day" fontSize={11} tickFormatter={(d) => d.slice(5)} />
            <YAxis yAxisId="left" fontSize={11} allowDecimals={false} />
            <YAxis yAxisId="right" orientation="right" fontSize={11} allowDecimals={false} />
            <Tooltip />
            <Legend />
            <Bar yAxisId="left" dataKey="new_logins" name="신규" fill={C.explore} radius={[3, 3, 0, 0]} />
            <Line yAxisId="right" type="monotone" dataKey="cumulative" name="누적" stroke={C.intent} strokeWidth={2} dot={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </ChartCard>

      <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm lg:col-span-2">
        <h2 className="text-sm font-bold text-gray-900">🔁 공유 바이럴 — 여행 스타일 테스트</h2>
        <p className="mt-0.5 text-xs text-gray-400">
          공유한 세션 대비 공유 링크로 들어온 세션 ·{' '}
          <span className="font-semibold text-amber-600">
            이 유입은 아래 채널 표에서 direct/unknown 으로 흩어져 별도 채널로 안 잡힙니다
          </span>
        </p>
        <SectionBody {...stateOf('travelTest')} minHeight="h-56">
          <>
            <div className="mt-4 grid grid-cols-3 gap-3">
              <KpiCard label="공유 발생" value={NUM(viral.shared)} />
              <KpiCard label="공유 유입" value={NUM(viral.inflow)} />
              <KpiCard
                label="유입 배수"
                value={viral.multiple == null ? '—' : `${viral.multiple}×`}
                sub="공유 1건당 유입"
                emphasis
              />
            </div>
            <div className="mt-4 h-56">
              <ResponsiveContainer>
                <BarChart data={travelTest}>
                  <CartesianGrid strokeDasharray="3 3" stroke={C.grid} />
                  <XAxis dataKey="day" fontSize={11} tickFormatter={(d) => d.slice(5)} />
                  <YAxis fontSize={11} allowDecimals={false} />
                  <Tooltip />
                  <Legend {...MINI_LEGEND} />
                  <Bar dataKey="shared" name="공유 발생" fill={C.intent} radius={[3, 3, 0, 0]} />
                  <Bar dataKey="shared_inflow" name="공유 유입" fill={C.brand} radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </>
        </SectionBody>
      </section>

      <div className="lg:col-span-2">
        <ChannelsCard data={data.channels} state={stateOf('channels')} />
      </div>
    </div>
  )
}
