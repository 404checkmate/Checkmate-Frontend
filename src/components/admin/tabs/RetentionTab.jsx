import { NUM, PCT } from '@/components/admin/metricsFormat'
import { EpochBadge, TableCard } from '@/components/admin/MetricPrimitives'

export default function RetentionTab({ data, stateOf }) {
  const retention = data.retention ?? []
  const saveRetention = data.saveRetention ?? []

  return (
    <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
      <TableCard
        title="가입 코호트별 D1/D7 리텐션"
        note="가입일이 선택 기간 안인 코호트"
        columns={['가입일', '가입', 'D1 복귀', 'D7 복귀', 'D1%', 'D7%']}
        rows={retention}
        state={stateOf('retention')}
        renderRow={(r) => (
          <tr key={r.cohort_day} className="border-b border-gray-50 text-gray-700">
            <td className="whitespace-nowrap py-2 pr-3">{r.cohort_day}</td>
            <td className="py-2 pr-3">{NUM(r.signups)}</td>
            <td className="py-2 pr-3">{NUM(r.d1_returned)}</td>
            <td className="py-2 pr-3">{NUM(r.d7_returned)}</td>
            <td className="py-2 pr-3">{PCT(r.d1_pct)}</td>
            <td className="py-2 pr-3">{PCT(r.d7_pct)}</td>
          </tr>
        )}
      />

      <TableCard
        title="저장 유저 vs 비저장 유저 재방문율"
        badge={<EpochBadge />}
        note="기간 선택과 무관한 누적 지표 — 조회 시점마다 값이 달라진다"
        columns={['저장 경험', '유저수', '평균 방문일수', '재방문 유저', '재방문율']}
        rows={saveRetention}
        state={stateOf('saveRetention')}
        renderRow={(r) => (
          <tr key={String(r.ever_saved)} className="border-b border-gray-50 text-gray-700">
            <td className="py-2 pr-3">{r.ever_saved ? '있음' : '없음'}</td>
            <td className="py-2 pr-3">{NUM(r.users)}</td>
            <td className="py-2 pr-3">{r.avg_visit_days}</td>
            <td className="py-2 pr-3">{NUM(r.returned_users)}</td>
            <td className="py-2 pr-3">{PCT(r.return_pct)}</td>
          </tr>
        )}
      />
    </div>
  )
}
