import { useState } from 'react'
import { NUM, PCT, PRESETS, rangeFromPreset, ratioPct } from '@/components/admin/metricsFormat'
import { downloadMetricsExport, readBlobErrorMessage } from '@/api/admin'
import { saveBlob } from '@/utils/downloadBlob'

/** 기간 선택 — 프리셋 버튼 + 직접 입력 */
export function RangePicker({ range, onChange }) {
  const [activePreset, setActivePreset] = useState('30d')

  const applyPreset = (preset) => {
    setActivePreset(preset.key)
    onChange(rangeFromPreset(preset))
  }

  const applyManual = (key, value) => {
    setActivePreset(null)
    onChange({ ...range, [key]: value })
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {PRESETS.map((p) => (
        <button
          key={p.key}
          type="button"
          onClick={() => applyPreset(p)}
          className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${
            activePreset === p.key
              ? 'bg-teal-600 text-white'
              : 'border border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
          }`}
        >
          {p.label}
        </button>
      ))}
      <div className="flex items-center gap-1 text-sm text-gray-600">
        <input
          type="date"
          value={range.from}
          max={range.to}
          onChange={(e) => applyManual('from', e.target.value)}
          className="rounded-lg border border-gray-200 bg-white px-2 py-1.5"
        />
        <span>~</span>
        <input
          type="date"
          value={range.to}
          min={range.from}
          onChange={(e) => applyManual('to', e.target.value)}
          className="rounded-lg border border-gray-200 bg-white px-2 py-1.5"
        />
      </div>
    </div>
  )
}

/**
 * 지표 파일 내보내기 — 현재 선택 기간의 모든 데이터셋을 한 파일로 받는다.
 * CSV 는 데이터셋마다 `## key` 헤더로 구분된 단일 파일(Excel 바로 열림),
 * JSON 은 데이터셋별 배열이라 분석 도구에 그대로 넣기 좋다.
 */
export function ExportButtons({ range }) {
  const [busy, setBusy] = useState(null) // null | 'csv' | 'json'
  const [err, setErr] = useState('')

  const run = async (format) => {
    setBusy(format)
    setErr('')
    try {
      const { blob, filename } = await downloadMetricsExport(range, { format })
      saveBlob(blob, filename)
    } catch (e) {
      const serverMsg = await readBlobErrorMessage(e)
      setErr(
        serverMsg ||
          (e?.response?.status === 403 ? '관리자 권한이 없습니다.' : '다운로드에 실패했습니다.'),
      )
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => run('csv')}
          disabled={busy !== null}
          className="rounded-full bg-gray-900 px-4 py-1.5 text-sm font-semibold text-white transition hover:bg-gray-700 disabled:opacity-50"
        >
          {busy === 'csv' ? '내보내는 중…' : '↓ CSV 다운로드'}
        </button>
        <button
          type="button"
          onClick={() => run('json')}
          disabled={busy !== null}
          className="rounded-full border border-gray-200 bg-white px-4 py-1.5 text-sm font-semibold text-gray-600 transition hover:bg-gray-50 disabled:opacity-50"
        >
          {busy === 'json' ? '…' : 'JSON'}
        </button>
      </div>
      <p className="text-[11px] text-gray-400">선택 기간의 전체 지표 17종</p>
      {err ? <p className="text-[11px] font-semibold text-red-600">{err}</p> : null}
    </div>
  )
}

/** 증감 뱃지 — 숫자만으로는 좋고 나쁨을 알 수 없어 방향을 함께 준다 */
export function DeltaBadge({ value, invert = false }) {
  if (value == null) return <span className="text-[11px] text-gray-300">비교 기간 없음</span>
  const flat = value === 0
  const good = invert ? value < 0 : value > 0
  const tone = flat ? 'text-gray-400' : good ? 'text-emerald-600' : 'text-red-500'
  const arrow = flat ? '–' : value > 0 ? '▲' : '▼'
  return (
    <span className={`text-[11px] font-semibold ${tone}`}>
      {arrow} {Math.abs(value)}%
    </span>
  )
}

/** 기간 필터를 받지 않는 누적 지표임을 명시 */
export function EpochBadge() {
  return (
    <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-semibold text-gray-500">
      전체 기간
    </span>
  )
}

export function KpiCard({ label, value, sub, delta, deltaInvert, emphasis = false }) {
  return (
    <div
      className={`rounded-2xl border bg-white p-4 shadow-sm ${
        emphasis ? 'border-teal-200' : 'border-gray-100'
      }`}
    >
      <p className="text-xs font-semibold text-gray-500">{label}</p>
      <p className={`mt-1 font-extrabold text-gray-900 ${emphasis ? 'text-3xl' : 'text-2xl'}`}>
        {value ?? '—'}
      </p>
      <div className="mt-0.5 flex items-center gap-2">
        {delta !== undefined ? <DeltaBadge value={delta} invert={deltaInvert} /> : null}
        {sub ? <span className="text-xs text-gray-400">{sub}</span> : null}
      </div>
    </div>
  )
}

/** 카드 내부 상태 — 로딩 스켈레톤 / 데이터셋 단위 에러 + 재시도 */
export function SectionBody({ loading, error, onRetry, minHeight = 'h-64', children }) {
  if (error) {
    return (
      <div
        className={`mt-3 flex ${minHeight} flex-col items-center justify-center gap-2 rounded-xl border border-red-100 bg-red-50 px-4 text-center`}
      >
        <p className="text-xs font-semibold text-red-600">{error}</p>
        {onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="rounded-full border border-red-200 bg-white px-3 py-1 text-xs font-semibold text-red-600 hover:bg-red-50"
          >
            다시 시도
          </button>
        ) : null}
      </div>
    )
  }
  if (loading) return <div className={`mt-3 ${minHeight} animate-pulse rounded-xl bg-gray-100`} />
  return children
}

export function ChartCard({ title, note, badge, height = 'h-64', state, children }) {
  return (
    <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
      <h2 className="text-sm font-bold text-gray-900">
        {title}
        {badge}
      </h2>
      {note ? <p className="mt-0.5 text-xs text-gray-400">{note}</p> : null}
      <SectionBody {...state} minHeight={height}>
        <div className={`mt-4 ${height}`}>{children}</div>
      </SectionBody>
    </section>
  )
}

/**
 * 긴 문자열(원본 referrer URL 등)이 컬럼 폭을 밀어내 다른 컬럼을 화면 밖으로 내보내지 않도록
 * 잘라서 보여주고, 전문은 title 툴팁으로 남긴다.
 */
export function TruncatedCell({ value, width = 'max-w-[240px]', className = '' }) {
  return (
    <td className={`py-2 pr-3 ${className}`}>
      <span className={`block ${width} truncate`} title={value}>{value}</span>
    </td>
  )
}

/**
 * 표 본문 — 행 수와 무관하게 페이지 높이를 고정한다.
 * 컨테이너가 항상 max-height 안에서 스크롤되고(헤더는 sticky),
 * 기본은 상위 `initialRows` 행만 DOM 에 올린 뒤 '더보기' 로 펼친다.
 */
export function ScrollTable({ columns, rows, renderRow, initialRows = 12, maxHeight = 'max-h-[380px]' }) {
  const [expanded, setExpanded] = useState(false)
  const shown = expanded ? rows : rows.slice(0, initialRows)
  const hidden = rows.length - shown.length

  return (
    <>
      <div className={`mt-3 overflow-auto ${maxHeight}`}>
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-10 bg-white">
            <tr className="border-b border-gray-100 text-left text-xs text-gray-500">
              {columns.map((c) => (
                <th key={c} className="bg-white py-2 pr-3 font-semibold">{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 ? (
              <tr><td colSpan={columns.length} className="py-4 text-center text-gray-400">데이터 없음</td></tr>
            ) : (
              shown.map(renderRow)
            )}
          </tbody>
        </table>
      </div>
      {rows.length > initialRows ? (
        <div className="mt-2 flex items-center justify-between text-xs text-gray-400">
          <span>전체 {rows.length}행 중 {shown.length}행</span>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="font-semibold text-teal-700 hover:text-teal-900"
          >
            {expanded ? '접기' : `더보기 (+${hidden})`}
          </button>
        </div>
      ) : null}
    </>
  )
}

export function TableCard({ title, note, badge, columns, rows, renderRow, initialRows, maxHeight, state }) {
  return (
    <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
      <h2 className="text-sm font-bold text-gray-900">
        {title}
        {badge}
      </h2>
      {note ? <p className="mt-0.5 text-xs text-gray-400">{note}</p> : null}
      <SectionBody {...state} minHeight="h-56">
        <ScrollTable
          columns={columns}
          rows={rows}
          renderRow={renderRow}
          initialRows={initialRows}
          maxHeight={maxHeight}
        />
      </SectionBody>
    </section>
  )
}

/**
 * 미니 차트 아래 기간 합계 한 줄.
 * 일별 막대는 추이만 보여주고 총량/전환율은 못 읽는다.
 * 막대로 넣기엔 계열이 너무 많아지는 지표(이탈·공유유입)도 여기에 둔다.
 */
export function MiniStats({ items }) {
  return (
    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px]">
      {items.map((it) => (
        <span key={it.label} className={it.tone ?? 'text-gray-500'}>
          {it.label} <span className="font-bold">{it.value}</span>
        </span>
      ))}
    </div>
  )
}

/**
 * 핵심 퍼널을 단계형으로 그린다.
 * 꺾은선은 "각 단계가 시간에 따라 어떻게 변했나"에 답하지만,
 * 실제로 알고 싶은 건 "어디서 새는가" 라서 단계 간 이탈을 전면에 둔다.
 */
export function FunnelSteps({ steps }) {
  const top = steps[0]?.value || 0
  return (
    <ol className="mt-4 space-y-2">
      {steps.map((s, i) => {
        const prev = i > 0 ? steps[i - 1] : null
        const conv = prev ? ratioPct(s.value, prev.value) : null
        const width = top > 0 ? Math.max((100 * s.value) / top, 1.5) : 0
        return (
          <li key={s.stage}>
            {prev ? (
              <div className="flex items-center gap-2 py-1 pl-1 text-[11px]">
                <span className="text-gray-300">↓</span>
                <span className="font-semibold text-gray-500">{PCT(conv)}</span>
                <span className="text-gray-400">
                  이탈 {NUM(Math.max(prev.value - s.value, 0))}
                </span>
                {s.note ? <span className="text-amber-600">· {s.note}</span> : null}
              </div>
            ) : null}
            <div className="flex items-center gap-3">
              <span className="w-16 shrink-0 text-xs font-semibold text-gray-600">{s.stage}</span>
              <div className="h-7 flex-1 overflow-hidden rounded-md bg-gray-50">
                <div
                  className="flex h-full items-center rounded-md px-2 text-xs font-bold text-white"
                  style={{ width: `${width}%`, backgroundColor: s.color }}
                >
                  {width > 12 ? NUM(s.value) : null}
                </div>
              </div>
              {width <= 12 ? (
                <span className="w-14 shrink-0 text-xs font-bold text-gray-700">{NUM(s.value)}</span>
              ) : (
                <span className="w-14 shrink-0" />
              )}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
