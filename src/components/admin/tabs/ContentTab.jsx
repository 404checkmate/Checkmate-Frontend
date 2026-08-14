import { NUM } from '@/components/admin/metricsFormat'
import { EpochBadge, TableCard } from '@/components/admin/MetricPrimitives'

export default function ContentTab({ data, stateOf }) {
  const contentGap = data.contentGap ?? []

  return (
    <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
      <TableCard
        title="목적지 탐색수 vs 아티클 보유"
        badge={<EpochBadge />}
        note="기간 선택과 무관 · 아티클 추가 시 백엔드 ARTICLE_DESTINATIONS 업데이트 필요"
        columns={['목적지', '탐색수', '아티클']}
        rows={contentGap}
        state={stateOf('contentGap')}
        renderRow={(r) => (
          <tr key={r.dest} className="border-b border-gray-50 text-gray-700">
            <td className="py-2 pr-3">{r.dest}</td>
            <td className="py-2 pr-3">{NUM(r.trips)}</td>
            <td className="py-2 pr-3">
              {r.has_article ? '✅' : <span className="font-semibold text-red-500">❌ 갭</span>}
            </td>
          </tr>
        )}
      />
    </div>
  )
}
