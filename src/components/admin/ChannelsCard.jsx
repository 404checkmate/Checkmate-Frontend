import { Fragment, useMemo, useState } from 'react'
import { NUM, PCT } from '@/components/admin/metricsFormat'
import { ScrollTable, SectionBody, TruncatedCell } from '@/components/admin/MetricPrimitives'

const CHANNEL_VIEWS = [
  { key: 'summary', label: '합계' },
  { key: 'daily', label: '일별' },
]

/**
 * 유입 채널 — 기본은 기간 합계(매체 단위).
 * 정규화 전에는 (날짜 × 원본URL) 카디널리티라 이 표 하나가 페이지 스크롤의 대부분을 차지했다.
 * 합계 행을 클릭하면 그 채널의 원본 referrer TOP5 로 드릴다운한다.
 */
export default function ChannelsCard({ data, state }) {
  const [view, setView] = useState('summary')
  const [openChannel, setOpenChannel] = useState(null)

  const summary = data?.summary ?? []
  const daily = data?.daily ?? []
  const referrers = data?.referrers ?? []

  const refsByChannel = useMemo(() => {
    const map = new Map()
    for (const r of referrers) {
      const list = map.get(r.channel)
      if (list) list.push(r)
      else map.set(r.channel, [r])
    }
    return map
  }, [referrers])

  const totalSessions = useMemo(
    () => summary.reduce((acc, r) => acc + (Number(r.sessions) || 0), 0),
    [summary],
  )

  return (
    <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-gray-900">유입 채널별 세션</h2>
          <p className="mt-0.5 text-xs text-gray-400">
            referrer 를 매체 단위로 정규화 · 합계 {NUM(totalSessions)} 세션 · 행 클릭 시 원본 URL TOP5
          </p>
        </div>
        <div className="flex rounded-full border border-gray-200 p-0.5 text-xs font-semibold">
          {CHANNEL_VIEWS.map((v) => (
            <button
              key={v.key}
              type="button"
              onClick={() => setView(v.key)}
              className={`rounded-full px-3 py-1 transition ${
                view === v.key ? 'bg-teal-600 text-white' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>
      </div>

      <SectionBody {...state} minHeight="h-56">
        {view === 'summary' ? (
          <ScrollTable
            columns={['채널', '세션수', '점유율']}
            rows={summary}
            initialRows={10}
            renderRow={(r) => {
              const detail = refsByChannel.get(r.channel) ?? []
              const open = openChannel === r.channel
              return (
                <Fragment key={r.channel}>
                  <tr
                    onClick={() => setOpenChannel(open ? null : r.channel)}
                    className={`border-b border-gray-50 text-gray-700 ${
                      detail.length > 0 ? 'cursor-pointer hover:bg-gray-50' : ''
                    }`}
                  >
                    <td className="py-2 pr-3">
                      <span className="mr-1 inline-block w-3 text-gray-400">
                        {detail.length > 0 ? (open ? '▾' : '▸') : ''}
                      </span>
                      {r.channel}
                    </td>
                    <td className="py-2 pr-3">{NUM(r.sessions)}</td>
                    <td className="py-2 pr-3">{PCT(r.share_pct)}</td>
                  </tr>
                  {open
                    ? detail.map((d) => (
                        <tr key={`${r.channel}-${d.source}`} className="border-b border-gray-50 bg-gray-50/60 text-xs text-gray-500">
                          <TruncatedCell value={d.source} width="max-w-[260px]" className="pl-5" />
                          <td className="py-2 pr-3">{NUM(d.sessions)}</td>
                          <td className="py-2 pr-3" />
                        </tr>
                      ))
                    : null}
                </Fragment>
              )
            }}
          />
        ) : (
          <ScrollTable
            columns={['날짜', '채널', '세션수']}
            rows={daily}
            initialRows={14}
            renderRow={(r, i) => (
              <tr key={`${r.day}-${r.channel}-${i}`} className="border-b border-gray-50 text-gray-700">
                <td className="whitespace-nowrap py-2 pr-3">{r.day}</td>
                <TruncatedCell value={r.channel} width="max-w-[180px]" />
                <td className="py-2 pr-3">{NUM(r.sessions)}</td>
              </tr>
            )}
          />
        )}
      </SectionBody>

      <p className="mt-2 text-[11px] text-amber-600">
        ⚠️ session_start 에 utm_source 계측 전까지는 direct/unknown 비중이 과대 집계됩니다.
      </p>
    </section>
  )
}
