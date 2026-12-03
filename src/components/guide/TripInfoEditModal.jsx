import { useState } from 'react'

/**
 * 여행 정보(이름·출발일·도착일) 수정 — PATCH /trips/:id. 여행을 만든 사람만 연다 (QA C11).
 *
 * @param {{ title: string, tripStart: string, tripEnd: string }} initial  날짜는 YYYY-MM-DD
 * @param {(values: { title: string, tripStart: string, tripEnd: string }) => Promise<void>} onSave
 *   실패하면 throw — 메시지를 창 안에 보여 주고 창은 열어 둔다
 */
export default function TripInfoEditModal({ open, initial, onSave, onClose }) {
  if (!open) return null
  // 열 때마다 initial 로 새로 시작하도록 key 로 다시 마운트
  return <TripInfoEditDialog key={`${initial.title}|${initial.tripStart}|${initial.tripEnd}`} initial={initial} onSave={onSave} onClose={onClose} />
}

function TripInfoEditDialog({ initial, onSave, onClose }) {
  const [title, setTitle] = useState(initial.title)
  const [tripStart, setTripStart] = useState(initial.tripStart)
  const [tripEnd, setTripEnd] = useState(initial.tripEnd)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const submit = async (e) => {
    e.preventDefault()
    const nextTitle = title.trim()
    if (!nextTitle) return setError('여행 이름을 입력해 주세요.')
    if (!tripStart || !tripEnd) return setError('출발일과 도착일을 모두 골라 주세요.')
    if (tripStart > tripEnd) return setError('도착일은 출발일과 같거나 그 뒤여야 해요.')
    setSaving(true)
    setError('')
    try {
      await onSave({ title: nextTitle, tripStart, tripEnd })
    } catch (err) {
      setError(err?.message || '저장하지 못했어요. 잠시 후 다시 시도해 주세요.')
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[120] flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4"
      role="presentation"
      onClick={saving ? undefined : onClose}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="trip-info-edit-title"
        onSubmit={submit}
        // 브라우저 기본 검사(도착일 min) 대신 아래 안내 문구로 알린다
        noValidate
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl sm:p-6"
      >
        <h2 id="trip-info-edit-title" className="mb-1 text-lg font-extrabold text-[#0a3d3d]">
          여행 정보 수정
        </h2>
        <p className="mb-4 text-sm text-gray-500">바꾼 내용은 나의 체크리스트 목록과 함께 준비하는 멤버 화면에도 반영돼요.</p>

        <label className="mb-3 block">
          <span className="mb-1 block text-xs font-semibold text-gray-600">여행 이름</span>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={100}
            className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900"
          />
        </label>

        <div className="mb-4 grid grid-cols-2 gap-3">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-gray-600">출발일</span>
            <input
              type="date"
              value={tripStart}
              onChange={(e) => setTripStart(e.target.value)}
              className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-gray-600">도착일</span>
            <input
              type="date"
              value={tripEnd}
              min={tripStart || undefined}
              onChange={(e) => setTripEnd(e.target.value)}
              className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900"
            />
          </label>
        </div>

        {error ? (
          <p role="alert" className="mb-4 rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            {error}
          </p>
        ) : null}

        <div className="flex gap-3">
          <button
            type="submit"
            disabled={saving}
            className="min-h-11 flex-1 rounded-2xl bg-teal-600 py-2.5 text-sm font-bold text-white hover:bg-teal-700 disabled:opacity-60"
          >
            {saving ? '저장 중…' : '저장'}
          </button>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="min-h-11 flex-1 rounded-2xl border-2 border-gray-200 bg-white py-2.5 text-sm font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-60"
          >
            취소
          </button>
        </div>
      </form>
    </div>
  )
}
