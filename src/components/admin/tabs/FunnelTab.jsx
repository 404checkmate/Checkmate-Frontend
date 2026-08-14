import { useMemo } from 'react'
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
} from 'recharts'
import { C, MINI_LEGEND, NUM, PCT, ratioPct, sumOf } from '@/components/admin/metricsFormat'
import {
  ChartCard,
  FunnelSteps,
  KpiCard,
  MiniStats,
  SectionBody,
  TableCard,
} from '@/components/admin/MetricPrimitives'

export default function FunnelTab({ data, stateOf }) {
  const funnel = data.funnel ?? []
  const guestPreview = data.guestPreview ?? []
  const travelTest = data.travelTest ?? []
  const travelTestTypes = data.travelTestTypes ?? []
  const collab = data.collab ?? []

  // 기간 합계 기준 단계/전환율 — 일별 비율의 평균은 기간 전체 비율과 다르므로 합계에서 재계산한다
  const agg = useMemo(() => {
    const visited = sumOf(funnel, 'visited')
    const explored = sumOf(funnel, 'explored')
    const selected = sumOf(funnel, 'selected')
    const savedIntent = sumOf(funnel, 'saved_intent')
    const saved = sumOf(funnel, 'saved')
    const loggedIn = sumOf(funnel, 'logged_in')
    const tripCreated = sumOf(funnel, 'trip_created')
    return {
      loggedIn,
      tripCreated,
      loginToTrip: ratioPct(tripCreated, loggedIn),
      steps: [
        { stage: '방문', value: visited, color: C.entry },
        { stage: '탐색', value: explored, color: C.explore },
        { stage: '항목선택', value: selected, color: C.engage },
        { stage: '저장시도', value: savedIntent, color: C.intent },
        { stage: '실제저장', value: saved, color: C.success, note: '로그인 관문' },
      ],
      visitToExplore: ratioPct(explored, visited),
      exploreToIntent: ratioPct(savedIntent, explored),
      intentToPersist: ratioPct(saved, savedIntent),
      exploreToSave: ratioPct(saved, explored),
    }
  }, [funnel])

  // 부가 퍼널 기간 합계 — 일별 막대가 못 보여주는 총량·전환율, 그리고 막대로 넣기 어려운 이탈/공유유입
  const sideFunnels = useMemo(() => {
    const joins = sumOf(collab, 'trip_joins')
    const declines = sumOf(collab, 'trip_declines')
    return {
      guest: [
        { label: '진입', value: NUM(sumOf(guestPreview, 'preview_opened')) },
        { label: '저장', value: NUM(sumOf(guestPreview, 'guest_saved')) },
        { label: '이탈', value: NUM(sumOf(guestPreview, 'left_anyway')), tone: 'text-red-500' },
        {
          label: '진입→저장',
          value: PCT(ratioPct(sumOf(guestPreview, 'guest_saved'), sumOf(guestPreview, 'preview_opened'))),
        },
      ],
      test: [
        { label: '완료', value: NUM(sumOf(travelTest, 'completed')) },
        { label: '공유유입', value: NUM(sumOf(travelTest, 'shared_inflow')), tone: 'text-teal-600' },
        {
          label: '시작→완료',
          value: PCT(ratioPct(sumOf(travelTest, 'completed'), sumOf(travelTest, 'started'))),
        },
        {
          label: '완료→체크리스트',
          value: PCT(ratioPct(sumOf(travelTest, 'checklist_created'), sumOf(travelTest, 'completed'))),
        },
      ],
      collab: [
        { label: '친구성립', value: NUM(sumOf(collab, 'friends_made')) },
        { label: '합류', value: NUM(joins) },
        { label: '거절', value: NUM(declines), tone: 'text-red-500' },
        { label: '수락률', value: PCT(ratioPct(joins, joins + declines)) },
      ],
    }
  }, [guestPreview, travelTest, collab])

  return (
    <div className="mt-5 space-y-5">
      <section className="rounded-2xl border border-teal-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-bold text-gray-900">핵심 퍼널 — 선택 기간 합계</h2>
        <p className="mt-0.5 text-xs text-gray-400">
          단계 사이 숫자가 다음 단계로의 전환율 · 저장시도→실제저장이 로그인 관문에서 새는 비율
        </p>
        <SectionBody {...stateOf('funnel')} minHeight="h-72">
          <>
            <FunnelSteps steps={agg.steps} />
            <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
              <KpiCard label="방문→탐색" value={PCT(agg.visitToExplore)} />
              <KpiCard label="탐색→저장시도" value={PCT(agg.exploreToIntent)} sub="게스트 포함" />
              <KpiCard
                label="저장시도→실제저장"
                value={PCT(agg.intentToPersist)}
                sub="로그인 관문 누수"
                emphasis
              />
              <KpiCard label="탐색→실제저장" value={PCT(agg.exploreToSave)} sub="로그인 저장만" />
            </div>

            {/* 로그인 이후 경로 — 백엔드가 계산해두고 화면에 없던 구간 */}
            <div className="mt-3 grid grid-cols-3 gap-3">
              <KpiCard label="로그인 세션" value={NUM(agg.loggedIn)} />
              <KpiCard label="여행 생성" value={NUM(agg.tripCreated)} />
              <KpiCard label="로그인→여행생성" value={PCT(agg.loginToTrip)} />
            </div>
          </>
        </SectionBody>
      </section>

      <ChartCard
        title="탐색→저장 전환율 추이"
        note="저장 = guide_archives 기준"
        state={stateOf('funnel')}
      >
        <ResponsiveContainer>
          <LineChart data={funnel}>
            <CartesianGrid strokeDasharray="3 3" stroke={C.grid} />
            <XAxis dataKey="day" fontSize={11} tickFormatter={(d) => d.slice(5)} />
            <YAxis fontSize={11} unit="%" />
            <Tooltip formatter={(v) => `${v}%`} />
            <Line type="monotone" dataKey="explore_to_save_pct" name="탐색→저장%" stroke={C.success} strokeWidth={2} />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>

      {/* 부가 퍼널 3종 — 개별로는 비슷하게 생겨 구분이 안 돼 한 섹션으로 묶고 크기를 낮춘다 */}
      <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-bold text-gray-900">부가 퍼널</h2>
        <p className="mt-0.5 text-xs text-gray-400">
          게스트 프리뷰 · 여행 스타일 테스트 · 친구/협업 — 일별 세션 수
        </p>
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div>
            <p className="mb-1 text-xs font-semibold text-gray-500">게스트 프리뷰</p>
            <SectionBody {...stateOf('guestPreview')} minHeight="h-56">
              <>
                <div className="h-56">
                  <ResponsiveContainer>
                    <BarChart data={guestPreview}>
                      <CartesianGrid strokeDasharray="3 3" stroke={C.grid} />
                      <XAxis dataKey="day" fontSize={10} tickFormatter={(d) => d.slice(5)} />
                      <YAxis fontSize={10} allowDecimals={false} width={28} />
                      <Tooltip />
                      <Legend {...MINI_LEGEND} />
                      <Bar dataKey="preview_opened" name="프리뷰진입" fill={C.entry} radius={[2, 2, 0, 0]} />
                      <Bar dataKey="complete_clicked" name="완료클릭" fill={C.explore} radius={[2, 2, 0, 0]} />
                      <Bar dataKey="login_redirected" name="로그인이동" fill={C.engage} radius={[2, 2, 0, 0]} />
                      <Bar dataKey="guest_saved" name="저장완료" fill={C.success} radius={[2, 2, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <MiniStats items={sideFunnels.guest} />
              </>
            </SectionBody>
          </div>

          <div>
            <p className="mb-1 text-xs font-semibold text-gray-500">여행 스타일 테스트</p>
            <SectionBody {...stateOf('travelTest')} minHeight="h-56">
              <>
                <div className="h-56">
                  <ResponsiveContainer>
                    <BarChart data={travelTest}>
                      <CartesianGrid strokeDasharray="3 3" stroke={C.grid} />
                      <XAxis dataKey="day" fontSize={10} tickFormatter={(d) => d.slice(5)} />
                      <YAxis fontSize={10} allowDecimals={false} width={28} />
                      <Tooltip />
                      <Legend {...MINI_LEGEND} />
                      <Bar dataKey="landing_viewed" name="진입" fill={C.entry} radius={[2, 2, 0, 0]} />
                      <Bar dataKey="started" name="시작" fill={C.explore} radius={[2, 2, 0, 0]} />
                      <Bar dataKey="completed" name="완료" fill={C.engage} radius={[2, 2, 0, 0]} />
                      <Bar dataKey="shared" name="공유" fill={C.intent} radius={[2, 2, 0, 0]} />
                      <Bar dataKey="checklist_created" name="체크리스트" fill={C.success} radius={[2, 2, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <MiniStats items={sideFunnels.test} />
              </>
            </SectionBody>
          </div>

          <div>
            <p className="mb-1 text-xs font-semibold text-gray-500">친구 · 협업</p>
            <SectionBody {...stateOf('collab')} minHeight="h-56">
              <>
                <div className="h-56">
                  <ResponsiveContainer>
                    <BarChart data={collab}>
                      <CartesianGrid strokeDasharray="3 3" stroke={C.grid} />
                      <XAxis dataKey="day" fontSize={10} tickFormatter={(d) => d.slice(5)} />
                      <YAxis fontSize={10} allowDecimals={false} width={28} />
                      <Tooltip />
                      <Legend {...MINI_LEGEND} />
                      <Bar dataKey="friend_invites" name="친구초대" fill={C.entry} radius={[2, 2, 0, 0]} />
                      <Bar dataKey="friends_made" name="친구성립" fill={C.explore} radius={[2, 2, 0, 0]} />
                      <Bar dataKey="trip_invites" name="트립초대" fill={C.intent} radius={[2, 2, 0, 0]} />
                      <Bar dataKey="trip_joins" name="합류" fill={C.success} radius={[2, 2, 0, 0]} />
                      <Bar dataKey="trip_declines" name="거절" fill={C.danger} radius={[2, 2, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <MiniStats items={sideFunnels.collab} />
              </>
            </SectionBody>
          </div>
        </div>
      </section>

      <TableCard
        title="여행 테스트 결과 유형 분포"
        note="travel_test_completed 기준"
        columns={['결과 유형', '횟수', '비율']}
        rows={travelTestTypes}
        state={stateOf('travelTestTypes')}
        renderRow={(r) => (
          <tr key={r.result_type} className="border-b border-gray-50 text-gray-700">
            <td className="py-2 pr-3">{r.result_type}</td>
            <td className="py-2 pr-3">{NUM(r.cnt)}</td>
            <td className="py-2 pr-3">{PCT(r.pct)}</td>
          </tr>
        )}
      />
    </div>
  )
}
