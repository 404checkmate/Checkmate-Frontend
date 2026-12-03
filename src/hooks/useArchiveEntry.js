import { useState, useEffect, useMemo } from 'react'
import { fetchTripGuideArchives } from '@/api/guideArchives'

function normalizeTitle(title) {
  return String(title ?? '').trim().replace(/\s+/g, ' ').toLowerCase()
}
const titleKey = (title) => `title::${normalizeTitle(title)}`
const serverKey = (serverId) => `server::${String(serverId).trim()}`

/**
 * 보관함 항목들로 "이미 담긴 항목" 판정용 키 집합을 만든다 — id · serverId · 제목.
 *
 * 제목은 세부 카테고리 없이 비교한다. 예전엔 `세부카테고리::제목`으로 비교했는데,
 * 「직접 추가」 항목은 보관함 쪽 subCategory(없음/essentials)와 서버 체크리스트 쪽 categoryCode 가 달라
 * 필수품 추가(재검색) 목록에서 '보관함에 없음'으로 나와 한 번 더 담겼다(QA C9).
 * 한 체크리스트 안에서 제목이 같은 항목은 사실상 중복이라 제목만으로 묶는다.
 */
export function buildExistingArchiveKeySet(items) {
  const set = new Set()
  for (const i of items ?? []) {
    if (!i) continue
    if (i.id != null && String(i.id)) set.add(String(i.id))
    if (i.serverId != null && String(i.serverId).trim()) set.add(serverKey(i.serverId))
    if (normalizeTitle(i.title)) set.add(titleKey(i.title))
  }
  return set
}

/**
 * item.id 가 slug vs 백엔드 ID 로 엇갈려도(generateChecklist 응답엔 id 가 없어 slug 로 저장됐다가
 * listChecklistCandidates 에선 백엔드 ID 로 오는 경우) serverId · 제목으로 다시 비교한다.
 */
export function isInExistingArchive(item, existingSet) {
  if (!item) return false
  if (existingSet.has(String(item.id))) return true
  if (item.serverId != null && String(item.serverId).trim() && existingSet.has(serverKey(item.serverId))) return true
  return Boolean(normalizeTitle(item.title)) && existingSet.has(titleKey(item.title))
}

export function useArchiveEntry(tripId, archiveEntryId) {
  const [archiveEntry, setArchiveEntry] = useState(null)
  const [archiveEntryStatus, setArchiveEntryStatus] = useState(archiveEntryId ? 'loading' : 'idle')

  useEffect(() => {
    if (!archiveEntryId) {
      setArchiveEntry(null)
      setArchiveEntryStatus('idle')
      return undefined
    }
    let cancelled = false
    setArchiveEntryStatus('loading')
    ;(async () => {
      try {
        const list = await fetchTripGuideArchives(tripId)
        if (cancelled) return
        const found = list.find((e) => String(e.id) === String(archiveEntryId)) ?? null
        setArchiveEntry(found)
        setArchiveEntryStatus(found ? 'ready' : 'missing')
      } catch (err) {
        if (cancelled) return
        setArchiveEntry(null)
        setArchiveEntryStatus('error')
        if (import.meta.env.DEV) {
          console.warn('[useArchiveEntry] 조회 실패:', err?.message ?? err)
        }
      }
    })()
    return () => { cancelled = true }
  }, [tripId, archiveEntryId])

  const mergeToArchive = Boolean(archiveEntryId && archiveEntry)
  const archiveTargetMissing = Boolean(archiveEntryId && archiveEntryStatus === 'missing')
  const existingArchiveItemIds = useMemo(
    () => buildExistingArchiveKeySet(mergeToArchive ? archiveEntry.items : []),
    [mergeToArchive, archiveEntry],
  )

  return { archiveEntry, archiveEntryStatus, mergeToArchive, archiveTargetMissing, existingArchiveItemIds }
}
