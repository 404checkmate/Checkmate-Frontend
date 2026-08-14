import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
} from 'recharts'
import { C, NUM, PCT } from '@/components/admin/metricsFormat'
import {
  KpiCard,
  ScrollTable,
  SectionBody,
  TruncatedCell,
} from '@/components/admin/MetricPrimitives'

const providerLabel = (p) => (p === 'mrt' ? '마리트' : p === 'coupang' ? '쿠팡' : p)

export default function RevenueTab({ data, stateOf }) {
  const adTargeting = data.adTargeting ?? []
  const affiliateClicks = data.affiliateClicks ?? {}
  const affDaily = affiliateClicks.daily ?? []
  const affTopItems = affiliateClicks.topItems ?? []
  const affByProvider = affiliateClicks.byProvider ?? []
  const affSummary = affiliateClicks.summary ?? {}

  return (
    <div className="mt-5 space-y-5">
      <section className="rounded-2xl border border-amber-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-bold text-gray-900">💰 광고 타겟 항목 — 탐색 선택 점유율</h2>
        <p className="mt-0.5 text-xs text-gray-400">
          탐색 단계 "담기" 클릭 기준 상위 15 ·{' '}
          <span className="font-semibold text-teal-700">색칠된 막대 = 제휴/광고 매칭 가능</span> · 저장 유저수는 구매의도 지속 확인용
        </p>
        <SectionBody {...stateOf('adTargeting')} minHeight="h-72">
          <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="h-[420px]">
              <ResponsiveContainer>
                <BarChart data={adTargeting} layout="vertical" margin={{ left: 8, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={C.grid} horizontal={false} />
                  <XAxis type="number" fontSize={11} unit="%" />
                  <YAxis
                    type="category"
                    dataKey="title"
                    width={150}
                    fontSize={10}
                    interval={0}
                    tickFormatter={(t) => (t && t.length > 14 ? `${t.slice(0, 13)}…` : t)}
                  />
                  <Tooltip formatter={(v) => `${v}%`} />
                  <Bar dataKey="select_share_pct" name="선택점유율" radius={[0, 3, 3, 0]}>
                    {adTargeting.map((d, i) => (
                      <Cell key={i} fill={d.ad_category ? C.brand : C.muted} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div>
              <ScrollTable
                columns={['항목', '선택클릭', '점유율', '저장유저', '광고 매칭']}
                rows={adTargeting}
                initialRows={15}
                maxHeight="max-h-[420px]"
                renderRow={(r, i) => (
                  <tr key={`${r.title}-${i}`} className="border-b border-gray-50 text-gray-700">
                    <TruncatedCell value={r.title} width="max-w-[180px]" />
                    <td className="py-2 pr-3">{NUM(r.select_clicks)}</td>
                    <td className="py-2 pr-3">{PCT(r.select_share_pct)}</td>
                    <td className="py-2 pr-3">{NUM(r.save_users)}</td>
                    <td className="py-2 pr-3">
                      {r.ad_category ? (
                        <span className="whitespace-nowrap rounded-full bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-700">
                          {r.ad_category}
                        </span>
                      ) : (
                        <span className="text-gray-300">—</span>
                      )}
                    </td>
                  </tr>
                )}
              />
            </div>
          </div>
        </SectionBody>
      </section>

      <section className="rounded-2xl border border-teal-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-bold text-gray-900">🔗 제휴 클릭 지표 — 쿠팡·마이리얼트립</h2>
        <p className="mt-0.5 text-xs text-gray-400">
          제휴 버튼 클릭 기준 · 구매 전환·수익은 제휴사 리포트에서 확인(우리 DB 밖) · 팀원/dev 제외
        </p>
        <SectionBody {...stateOf('affiliateClicks')} minHeight="h-72">
          <>
            <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
              <KpiCard label="제휴 클릭" value={NUM(affSummary.total_clicks)} />
              <KpiCard label="클릭 세션" value={NUM(affSummary.click_sessions)} />
              <KpiCard label="탐색→클릭" value={PCT(affSummary.explore_to_click_pct)} sub="탐색 세션 중" />
              <KpiCard label="저장→클릭" value={PCT(affSummary.save_to_click_pct)} sub="저장 세션 중" />
            </div>

            <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div>
                <p className="mb-2 text-xs font-semibold text-gray-500">일별 제휴 클릭</p>
                <div className="h-64">
                  <ResponsiveContainer>
                    <LineChart data={affDaily}>
                      <CartesianGrid strokeDasharray="3 3" stroke={C.grid} />
                      <XAxis dataKey="day" fontSize={11} tickFormatter={(d) => (d ? d.slice(5) : d)} />
                      <YAxis fontSize={11} allowDecimals={false} />
                      <Tooltip />
                      <Legend />
                      <Line type="monotone" dataKey="total" name="전체" stroke={C.brand} strokeWidth={2} dot={false} />
                      <Line type="monotone" dataKey="coupang" name="쿠팡" stroke={C.intent} dot={false} />
                      <Line type="monotone" dataKey="mrt" name="마리트" stroke={C.explore} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
                {affByProvider.length > 0 ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {affByProvider.map((p) => (
                      <span
                        key={p.provider}
                        className="rounded-full bg-gray-100 px-2.5 py-1 text-[11px] font-semibold text-gray-600"
                      >
                        {providerLabel(p.provider)} {NUM(p.clicks)}클릭 · {NUM(p.sessions)}세션
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
              <div>
                <p className="mb-2 text-xs font-semibold text-gray-500">항목별 클릭 TOP 15</p>
                <ScrollTable
                  columns={['항목', 'provider', '클릭', '세션']}
                  rows={affTopItems}
                  initialRows={15}
                  maxHeight="max-h-[300px]"
                  renderRow={(r, i) => (
                    <tr key={`${r.item}-${i}`} className="border-b border-gray-50 text-gray-700">
                      <TruncatedCell value={r.item} width="max-w-[180px]" />
                      <td className="py-2 pr-3">{providerLabel(r.provider)}</td>
                      <td className="py-2 pr-3">{NUM(r.clicks)}</td>
                      <td className="py-2 pr-3">{NUM(r.sessions)}</td>
                    </tr>
                  )}
                />
              </div>
            </div>
          </>
        </SectionBody>
      </section>
    </div>
  )
}
