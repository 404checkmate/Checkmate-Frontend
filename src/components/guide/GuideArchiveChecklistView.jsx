import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { DndContext, DragOverlay, closestCorners } from '@dnd-kit/core'
import {
  patchSavedItemContent,
  removeSavedItem,
  saveItemForTrip,
  setSavedItemChecked,
} from '@/utils/savedTripItems'
import { patchGuideArchiveEntry } from '@/utils/guideArchiveStorage'
import { updateGuideArchive } from '@/api/guideArchives'
import { trackEvent } from '@/utils/analyticsTracker'
import { deselectChecklistItem, editChecklistItem, upsertChecklistItems } from '@/api/checklists'
import { listTripMembers } from '@/api/tripMembers'
import { getMe } from '@/api/auth'
import { notifyTripChange } from '@/lib/tripSyncBus'
import {
  loadTripMembersCache,
  saveTripMembersCache,
  saveEntryItemMetaCache,
} from '@/utils/collabMetaStorage'
import { buildGuideArchiveDateLine, buildGuideArchiveListTitle } from '@/utils/guideArchivePresentation'
import { CATEGORIES } from '@/mocks/searchData'
import { saveEntryChecklistChecks } from '@/utils/guideArchiveEntryChecklistStorage'
import {
  BAGGAGE_SECTION_LABEL,
  GUIDE_USER_DIRECT_CATEGORY,
  GUIDE_USER_DIRECT_SECTION_LABEL,
  resolveBaggageSection,
} from '@/utils/guideArchiveBaggage'
import { buildGuideArchiveDirectDroppableId } from '@/utils/guideArchiveChecklistReorder'
import { GUIDE_ARCHIVE_DROP_ANIMATION, resolveDirectAddCategory } from '@/utils/guideArchiveSupplies'
import GuideArchiveSectionDndList from '@/components/guide/GuideArchiveSectionDndList'
import { GuideArchiveChecklistDragPreview } from '@/components/guide/GuideArchiveSortableChecklistItem'
import GuideChecklistCategoryFilter, {
  VIEW_BASIS_SUPPLIES,
  VIEW_BASIS_BAGGAGE,
} from '@/components/guide/GuideChecklistCategoryFilter'
import GuideChecklistSectionEditModal from '@/components/guide/GuideChecklistSectionEditModal'
import GuideChecklistDirectAddModal from '@/components/guide/GuideChecklistDirectAddModal'
import GuideArchiveChecklistHeader from '@/components/guide/GuideArchiveChecklistHeader'
import GuideArchiveProgressCard from '@/components/guide/GuideArchiveProgressCard'
import GuideArchiveBottomBar from '@/components/guide/GuideArchiveBottomBar'
import GuideArchiveSaveConfirmModal from '@/components/guide/GuideArchiveSaveConfirmModal'
import GuideArchiveDeleteItemModal from '@/components/guide/GuideArchiveDeleteItemModal'
import { useMobileScrollChromeVisibility } from '@/hooks/useMobileScrollChromeVisibility'
import { useGuideArchiveReclassify } from '@/hooks/useGuideArchiveReclassify'
import { useGuideArchiveDnd } from '@/hooks/useGuideArchiveDnd'
import { useGuideArchiveChecks } from '@/hooks/useGuideArchiveChecks'
import { useEscapeKey } from '@/hooks/useEscapeKey'
import SectionHeaderWithHint from '@/components/guide/SectionHeaderWithHint'
import SuppliesView from '@/components/guide/SuppliesView'
import BaggageView from '@/components/guide/BaggageView'
import { useGuideArchiveSections } from '@/hooks/useGuideArchiveSections'

function calcProgress(items, checksState) {
  if (items.length === 0) return 0
  const checked = items.filter((it) => checksState[String(it.id)]).length
  return Math.round((checked / items.length) * 100)
}

// 드래그로 순서를 바꾼 뒤 자동 저장까지 기다리는 시간 — 연속으로 여러 번 옮기면 마지막 한 번만 저장
const ORDER_SAVE_DELAY_MS = 600

// 서버 동기화는 실제 trip(숫자 id)에서만 — 게스트('guest')는 로컬 전용
function isNumericTripId(tripId) {
  return /^\d+$/.test(String(tripId ?? ''))
}

/**
 * 가이드 보관함 상세 — 이 여행 스냅샷에 담긴 필수품을 하나씩 체크하며 준비합니다.
 * 체크 상태는 entry 단위로 저장되며, 같은 trip에 다른 여행지 목록이 있어도 섞이지 않습니다.
 * 체크/해제·수정·직접 추가·삭제·순서 변경은 모두 바로 저장됩니다. 「임시 저장」·「완료」는 진행률까지 한 번 더 저장합니다.
 * 준비물 **삭제**는 각 행의 휴지통에서 확인 후 스토리지에 즉시 반영됩니다.
 * **수정**: 각 행의 연필 아이콘으로 해당 항목만 편집 모달을 엽니다.
 * **직접 추가**: 고른 준비물 유형에 맞는 묶음(예: 준비물 → 필수 준비물)에 「직접 추가」 표시와 함께 들어갑니다.
 *   (예전 데이터의 `__guide_user_direct__` 항목만 본문 맨 아래 `직접 추가` 블록에 모입니다)
 * **순서 변경**: 카드 오른쪽 **드래그 핸들**만 잡고 이동(@dnd-kit). 놓은 뒤 잠깐(ORDER_SAVE_DELAY_MS) 기다렸다가
 *   자동 저장 — 연속 드래그는 한 번으로 합칩니다. 저장 전에 화면을 떠나면 그 자리에서 바로 저장하고,
 *   새로고침·탭 닫기는 저장이 끝날 때까지 브라우저 경고를 띄웁니다.
 * `onArchiveMutated`: 삭제·저장 후 부모가 스토리지에서 entry를 다시 읽을 때 호출합니다.
 */
export default function GuideArchiveChecklistView({ tripId, entry, companions = [], travelStyles = [], onArchiveMutated, isPreview = false, onItemsChange, onSaveIntent, syncTick = 0, tripDates = null, onEditTrip }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const navBarVisible = useMobileScrollChromeVisibility(true, pathname)

  // ── 기본 UI 상태 ──────────────────────────────────────
  const [saveConfirmOpen, setSaveConfirmOpen] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [tempSaved, setTempSaved] = useState(false)

  // ── 모달 상태 ──────────────────────────────────────────
  const [sectionEditModalOpen, setSectionEditModalOpen] = useState(false)
  const [editingSection, setEditingSection] = useState(null)
  const [sectionEditDraft, setSectionEditDraft] = useState(null)
  const [directAddModalOpen, setDirectAddModalOpen] = useState(false)
  const [deleteItemConfirm, setDeleteItemConfirm] = useState(null)
  const [directAddDraft, setDirectAddDraft] = useState({
    title: '', memo: '', prepType: '', subCategory: 'essentials', baggageType: 'none',
  })

  // ── 보기 필터 상태 ────────────────────────────────────
  const [viewBasis, setViewBasis] = useState(VIEW_BASIS_SUPPLIES)
  const [suppliesCategory, setSuppliesCategory] = useState('all')
  const [baggageSection, setBaggageSection] = useState('all')

  // ── 로컬 아이템 (드래그 순서용) ──────────────────────
  const entryOrderSignature = useMemo(
    () => `${entry.id}:${(entry.items ?? []).map((it) => String(it.id)).join('')}`,
    [entry.id, entry.items],
  )
  const [localItems, setLocalItems] = useState(() => entry.items ?? [])
  useEffect(() => {
    setLocalItems(entry.items ?? [])
  }, [entryOrderSignature])

  // ── 체크 상태 ─────────────────────────────────────────
  const { checks, setChecks, handleToggle, actors, itemMeta, setItemMeta } = useGuideArchiveChecks({ tripId, entry, syncTick })

  // ── 멤버 (개인/공동 짐 — 담당자 지정·집계 표시용) ──────
  const collabEnabled = !isPreview && isNumericTripId(tripId)
  // 마지막으로 본 멤버 목록을 캐시에서 즉시 복원 → 협업 UI가 첫 페인트부터 보인다
  const [tripMembers, setTripMembers] = useState(() => (collabEnabled ? loadTripMembersCache(tripId) : []))
  const [myUserId, setMyUserId] = useState(null)
  // 하단 안내 토스트 (개인/공동 전환, 순서 저장 실패)
  const [notice, setNotice] = useState(null)
  const noticeTimer = useRef(null)
  useEffect(() => () => window.clearTimeout(noticeTimer.current), [])
  const showNotice = useCallback((message) => {
    setNotice(message)
    window.clearTimeout(noticeTimer.current)
    noticeTimer.current = window.setTimeout(() => setNotice(null), 3200)
  }, [])
  useEffect(() => {
    if (!collabEnabled) return undefined
    let cancelled = false
    listTripMembers(tripId)
      .then((rows) => {
        if (cancelled) return
        const accepted = (Array.isArray(rows) ? rows : []).filter(
          (m) => !m.status || m.status === 'accepted',
        )
        setTripMembers(accepted)
        saveTripMembersCache(tripId, accepted)
      })
      .catch(() => {})
    getMe()
      .then((me) => { if (!cancelled) setMyUserId(me?.profile?.id != null ? String(me.profile.id) : null) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [tripId, collabEnabled, syncTick])

  // 개인 ↔ 공동 전환 — 서버가 체크 상태를 초기화하므로 로컬도 동일하게 (낙관적 반영)
  const handleScopeToggle = useCallback((item) => {
    const serverId = item.serverId
    if (!collabEnabled || serverId == null || !String(serverId).trim()) return
    const localId = String(item.id)
    const current = itemMeta[localId]?.scope ?? 'personal'
    const nextScope = current === 'personal' ? 'shared' : 'personal'
    const nextMeta = {
      ...itemMeta,
      [localId]: { scope: nextScope, personalSummary: null, assignee: null },
    }
    setItemMeta(nextMeta)
    saveEntryItemMetaCache(tripId, entry.id, nextMeta)
    const nextChecks = { ...checks, [localId]: false }
    setChecks(nextChecks)
    saveEntryChecklistChecks(tripId, entry.id, nextChecks)
    editChecklistItem(serverId, { scope: nextScope })
      .then(() => notifyTripChange(tripId, { kind: 'edit' }))
      .catch((err) => {
        console.warn(`[handleScopeToggle] editChecklistItem(${serverId}) 실패:`, err?.message)
      })
    // 전환 의미 + 체크 초기화 부수효과 안내 토스트
    showNotice(
      nextScope === 'shared'
        ? '👥 공동 짐으로 전환했어요 — 멤버 중 한 명만 준비하면 돼요 (체크 초기화)'
        : '🧍 개인 짐으로 전환했어요 — 멤버마다 각자 체크해요 (체크 초기화)',
    )
    trackEvent('item_scope_toggled', { item_id: localId, scope_after: nextScope, trip_id: tripId })
  }, [collabEnabled, itemMeta, setItemMeta, checks, setChecks, tripId, entry.id, showNotice])

  // 공동 짐 담당자 지정/해제 — assigneeUserId: string(지정) | null(해제)
  const handleAssign = useCallback((item, assigneeUserId) => {
    const serverId = item.serverId
    if (!collabEnabled || serverId == null || !String(serverId).trim()) return
    const localId = String(item.id)
    const member = assigneeUserId == null
      ? null
      : tripMembers.find((m) => String(m.userId) === String(assigneeUserId)) ?? null
    const nextMeta = {
      ...itemMeta,
      [localId]: {
        ...(itemMeta[localId] ?? { scope: 'shared', personalSummary: null }),
        assignee: member
          ? { userId: String(member.userId), nickname: member.nickname, profileImageUrl: member.profileImageUrl ?? null }
          : null,
      },
    }
    setItemMeta(nextMeta)
    saveEntryItemMetaCache(tripId, entry.id, nextMeta)
    editChecklistItem(serverId, { assigneeUserId: assigneeUserId == null ? null : String(assigneeUserId) })
      .then(() => notifyTripChange(tripId, { kind: 'edit' }))
      .catch((err) => {
        console.warn(`[handleAssign] editChecklistItem(${serverId}) 실패:`, err?.message)
      })
    trackEvent('item_assignee_changed', {
      item_id: localId,
      assigned: assigneeUserId != null,
      trip_id: tripId,
    })
  }, [collabEnabled, tripMembers, itemMeta, setItemMeta, tripId, entry.id])

  // ── 파생 필터 ─────────────────────────────────────────
  const dndLocked = sectionEditModalOpen || directAddModalOpen
  const effectiveBaggageFilter = viewBasis === VIEW_BASIS_BAGGAGE ? baggageSection : 'all'
  const effectiveItemCategory = viewBasis === VIEW_BASIS_SUPPLIES ? suppliesCategory : 'all'

  // ── 보관함 저장 큐 ─────────────────────────────────────
  // patchGuideArchiveEntry 는 "서버 snapshot 읽기 → 합치기 → 통째로 덮어쓰기"라, 두 저장이 겹치면
  // 늦게 끝난 쪽이 앞선 변경을 지운다(예: 순서 저장이 삭제보다 늦게 도착하면 지운 항목이 되살아남).
  // 이 화면에서 나가는 저장은 전부 이 큐로 한 줄로 보낸다.
  const archivePatchChainRef = useRef(Promise.resolve())
  const archivePatchPendingRef = useRef(0)
  const enqueueArchivePatch = useCallback((partial) => {
    archivePatchPendingRef.current += 1
    const run = archivePatchChainRef.current.then(() => patchGuideArchiveEntry(tripId, entry.id, partial))
    const settled = run.catch(() => null).finally(() => { archivePatchPendingRef.current -= 1 })
    archivePatchChainRef.current = settled
    return run
  }, [tripId, entry.id])

  // ── 순서 변경 자동 저장 (QA C7) ────────────────────────
  // 예전엔 드래그한 순서가 화면에만 있어서 「임시 저장」·「완료」 없이 나가면 경고 없이 원래대로 돌아갔다.
  const reorderPendingRef = useRef(false)
  const latestItemsRef = useRef(localItems)
  const orderSaveTimerRef = useRef(null)

  const setLocalItemsReordered = useCallback((updater) => {
    setLocalItems((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater
      if (next !== prev) reorderPendingRef.current = true
      return next
    })
  }, [])

  const cancelPendingOrderSave = useCallback(() => {
    window.clearTimeout(orderSaveTimerRef.current)
    orderSaveTimerRef.current = null
  }, [])

  const flushOrderSave = useCallback(() => {
    if (orderSaveTimerRef.current == null) return
    cancelPendingOrderSave()
    enqueueArchivePatch({ items: latestItemsRef.current })
      .catch(() => null)
      .then((saved) => {
        if (saved == null) showNotice('순서를 저장하지 못했어요. 「임시 저장」을 눌러 다시 시도해 주세요.')
      })
  }, [cancelPendingOrderSave, enqueueArchivePatch, showNotice])

  useEffect(() => {
    latestItemsRef.current = localItems
    if (!reorderPendingRef.current) return
    reorderPendingRef.current = false
    if (isPreview) {
      onItemsChange?.(localItems)
      return
    }
    window.clearTimeout(orderSaveTimerRef.current)
    orderSaveTimerRef.current = window.setTimeout(flushOrderSave, ORDER_SAVE_DELAY_MS)
  }, [localItems, isPreview, onItemsChange, flushOrderSave])

  // 화면을 떠날 때(다른 메뉴·뒤로 가기) 기다리던 순서 저장은 바로 보내고,
  // 새로고침·탭 닫기는 저장이 끝날 때까지 브라우저 기본 경고를 띄운다(문구는 바꿀 수 없음).
  useEffect(() => {
    if (isPreview) return undefined
    const onBeforeUnload = (e) => {
      if (orderSaveTimerRef.current == null && archivePatchPendingRef.current === 0) return
      flushOrderSave()
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload)
      flushOrderSave()
    }
  }, [isPreview, flushOrderSave])

  // ── 훅 ────────────────────────────────────────────────
  useGuideArchiveReclassify({ tripId: isPreview ? null : tripId, entry: isPreview ? null : entry, localItems, setLocalItems, onArchiveMutated })
  const {
    dndSensors,
    activeDragItem,
    activeDragRect,
    handleGuideArchiveDragStart,
    handleGuideArchiveDragCancel,
    handleGuideArchiveDragEndWithOverlay,
  } = useGuideArchiveDnd({ localItems, setLocalItems: setLocalItemsReordered, effectiveBaggageFilter, tripId, dndLocked })

  /** 키보드·스크린리더로 순서 바꿀 때의 안내 — dnd-kit 기본값은 영어라 한국어로 (QA C7) */
  const dndAccessibility = useMemo(() => {
    const nameOf = (id) => {
      const found = localItems.find((it) => String(it.id) === String(id))
      return found ? `「${found.title}」 항목` : '이 묶음'
    }
    return {
      screenReaderInstructions: {
        draggable:
          '순서를 바꾸려면 스페이스나 엔터로 항목을 잡고, 위아래 화살표로 옮긴 뒤 다시 스페이스나 엔터로 놓으세요. Esc 를 누르면 취소돼요.',
      },
      announcements: {
        onDragStart: ({ active }) => `${nameOf(active.id)}을 잡았어요.`,
        onDragOver: ({ active, over }) =>
          over ? `${nameOf(active.id)}을 ${nameOf(over.id)} 자리로 옮기는 중이에요.` : `${nameOf(active.id)}을 놓을 수 없는 곳이에요.`,
        onDragEnd: ({ active, over }) =>
          over ? `${nameOf(active.id)}을 ${nameOf(over.id)} 자리에 놓았어요.` : `${nameOf(active.id)}을 원래 자리에 두었어요.`,
        onDragCancel: ({ active }) => `옮기기를 취소했어요. ${nameOf(active.id)}은 원래 자리에 있어요.`,
      },
    }
  }, [localItems])

  // ── 섹션 파생 데이터 ──────────────────────────────────
  const items = localItems

  const {
    visibleSectionsByBaggage,
    directAddSectionItems,
    suppliesViewSections,
    visibleChecklistItemCount,
    firstVisibleBagKeyForHint,
    firstSuppliesCategoryForHint,
  } = useGuideArchiveSections({ items, viewBasis, effectiveBaggageFilter, effectiveItemCategory })

  // ── 진행도 ────────────────────────────────────────────
  const total = items.length
  const checkedCount = useMemo(() => items.filter((it) => checks[String(it.id)]).length, [items, checks])
  const progress = total > 0 ? Math.round((checkedCount / total) * 100) : 0

  const [titleOverride, setTitleOverride] = useState(null)
  const title = titleOverride ?? (entry?.name?.trim() || buildGuideArchiveListTitle(entry))
  // tripDates: 서버의 지금 여행 날짜 — 스냅샷 날짜는 저장 당시 값이라 여행 정보를 고친 뒤엔 다를 수 있다
  const dateLine =
    entry?.via === 'curation'
      ? ''
      : buildGuideArchiveDateLine(
          tripDates?.start && tripDates?.end ? { ...entry, tripStartDate: tripDates.start, tripEndDate: tripDates.end } : entry,
        )

  // 제목 인라인 수정 — 실제 저장된 보관함(서버 id)만 가능. 낙관적 갱신 후 PATCH.
  const titleEditable = !isPreview && /^\d+$/.test(String(entry?.id ?? ''))
  const entryId = entry?.id
  const handleSaveTitle = useCallback(async (name) => {
    const prev = title
    setTitleOverride(name)
    try {
      await updateGuideArchive(entryId, { name })
      onArchiveMutated?.()
      trackEvent('edit_text', { trip_id: tripId, field: 'archive_title' })
    } catch {
      setTitleOverride(prev) // 실패 롤백
    }
  }, [entryId, title, tripId, onArchiveMutated])

  // ── 모달/필터 효과 ─────────────────────────────────────
  const closeAllModals = useCallback(() => {
    setSectionEditModalOpen(false)
    setEditingSection(null)
    setSectionEditDraft(null)
    setDirectAddModalOpen(false)
    setDirectAddDraft({ title: '', memo: '', prepType: '', subCategory: 'essentials', baggageType: 'none' })
  }, [])

  useEffect(() => {
    if (items.length === 0) closeAllModals()
  }, [items.length, closeAllModals])

  useEffect(() => {
    if (suppliesCategory === 'ai_recommend') setSuppliesCategory('all')
  }, [suppliesCategory])

  const setViewBasisAndReset = useCallback((next) => {
    setViewBasis((current) => {
      if (current === next) return current
      if (next === VIEW_BASIS_SUPPLIES) setSuppliesCategory('all')
      else setBaggageSection('all')
      return next
    })
  }, [])

  // ── 모달 취소 핸들러 ─────────────────────────────────
  const cancelDirectAdd = useCallback(() => {
    setDirectAddModalOpen(false)
    setDirectAddDraft({ title: '', memo: '', prepType: '', subCategory: 'essentials', baggageType: 'none' })
  }, [])

  const cancelSectionEditor = useCallback(() => {
    setSectionEditModalOpen(false)
    setEditingSection(null)
    setSectionEditDraft(null)
  }, [])

  // ── Escape 키 ─────────────────────────────────────────
  useEscapeKey(saveConfirmOpen, () => setSaveConfirmOpen(false))
  useEscapeKey(sectionEditModalOpen, cancelSectionEditor)
  useEscapeKey(directAddModalOpen, cancelDirectAdd)

  // ── 핸들러 ────────────────────────────────────────────
  const openDirectAddModal = useCallback(() => {
    setDirectAddDraft({ title: '', memo: '', prepType: '', subCategory: 'essentials', baggageType: 'none' })
    setDirectAddModalOpen(true)
  }, [])

  const handleMoveUp = useCallback((itemId) => {
    setLocalItemsReordered((prev) => {
      const idx = prev.findIndex((it) => String(it.id) === String(itemId))
      if (idx <= 0) return prev
      const next = [...prev]
      ;[next[idx - 1], next[idx]] = [next[idx], next[idx - 1]]
      return next
    })
  }, [setLocalItemsReordered])

  const handleMoveDown = useCallback((itemId) => {
    setLocalItemsReordered((prev) => {
      const idx = prev.findIndex((it) => String(it.id) === String(itemId))
      if (idx < 0 || idx >= prev.length - 1) return prev
      const next = [...prev]
      ;[next[idx], next[idx + 1]] = [next[idx + 1], next[idx]]
      return next
    })
  }, [setLocalItemsReordered])

  const submitDirectAdd = useCallback(() => {
    const title = (directAddDraft.title ?? '').trim()
    if (!title) { window.alert('제목을 입력해 주세요.'); return }
    if (!directAddDraft.prepType) { window.alert('준비물 유형을 선택해주세요.'); return }
    const description = (directAddDraft.memo ?? '').trim()
    const id = `ga-direct-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
    const resolvedCategory = resolveDirectAddCategory(directAddDraft.prepType)
    const resolvedCategoryLabel = CATEGORIES.find((c) => c.value === resolvedCategory)?.label ?? resolvedCategory
    const subCategory = directAddDraft.prepType === 'item' ? (directAddDraft.subCategory || 'essentials') : undefined
    const baggageType = directAddDraft.baggageType || 'none'
    const newItem = {
      id, category: resolvedCategory, categoryLabel: resolvedCategoryLabel,
      title, description, prepType: directAddDraft.prepType, baggageType, subCategory,
      source: 'user_added',
    }
    const newItems = [...items, newItem]
    // 즉시 UI에 반영 — 서버 응답을 기다리지 않음
    setLocalItems(newItems)
    setChecks((prev) => ({ ...prev, [String(id)]: false }))
    setDirectAddModalOpen(false)
    setDirectAddDraft({ title: '', memo: '', prepType: '', subCategory: 'essentials', baggageType: 'none' })
    // 서버/로컬 저장 (비동기, refetch 트리거 없음 — race condition 방지)
    const nextChecks = { ...checks, [String(id)]: false }
    const progressN = calcProgress(newItems, nextChecks)
    if (!isPreview) {
      saveEntryChecklistChecks(tripId, entry.id, nextChecks)
      enqueueArchivePatch({
        items: newItems,
        checklistProgressPercent: progressN,
        checklistSavedAt: new Date().toISOString(),
      })
      saveItemForTrip(tripId, { id, category: GUIDE_USER_DIRECT_SECTION_LABEL, title, subtitle: description || title })
      // 서버에 실제 ChecklistItem으로 생성 → serverId 부여(공동/개인·담당자 편집 가능)
      if (isNumericTripId(tripId)) {
        upsertChecklistItems(tripId, [{
          title,
          description: description || undefined,
          categoryCode: resolvedCategory,
          prepType: directAddDraft.prepType,
          baggageType,
          source: 'user_added',
          orderIndex: newItems.length - 1,
        }])
          .then((res) => {
            const created = (res?.items ?? []).find((it) => (it.title ?? '').trim() === title)
            const serverId = created?.id != null ? String(created.id) : null
            if (!serverId) return
            const withServerId = (list) => list.map((it) => (String(it.id) === String(id) ? { ...it, serverId } : it))
            setLocalItems(withServerId)
            // newItems 가 아니라 최신 목록 기준 — 그사이 순서를 바꿨으면 그 순서를 덮어쓰지 않게
            enqueueArchivePatch({ items: withServerId(latestItemsRef.current) })
          })
          .catch(() => {})
      }
    }
    onItemsChange?.(newItems)
    trackEvent('edit_add', { trip_id: tripId, category: GUIDE_USER_DIRECT_CATEGORY })
  }, [directAddDraft, items, checks, setChecks, tripId, entry.id, isPreview, onItemsChange, enqueueArchivePatch])

  const openSectionEditorForSingleItem = useCallback((item) => {
    const bagKey = resolveBaggageSection(item)
    const categoryValue = item.category ?? '_misc'
    const categoryLabel = item.categoryLabel || item.category || '준비물'
    setEditingSection({ bagKey, categoryValue })
    setSectionEditDraft({
      categoryLabel,
      rows: [{ id: item.id, title: item.title ?? '', description: item.description ?? '', detail: item.detail ?? '' }],
    })
    setSectionEditModalOpen(true)
  }, [])

  const persistItemsAndChecks = useCallback((newItems, nextChecks) => {
    if (!isPreview) {
      const nextIds = new Set(newItems.map((it) => String(it.id)))
      for (const it of items) {
        const id = String(it.id)
        if (nextIds.has(id)) continue
        removeSavedItem(tripId, id)
        const serverId = it.serverId
        if (serverId && String(serverId).trim()) {
          deselectChecklistItem(serverId).catch((err) => {
            console.warn(
              `[GuideArchiveChecklistView] deselectChecklistItem(${serverId}) 실패:`,
              err?.response?.data?.message || err?.message || err,
            )
          })
        }
      }
      const progressN = calcProgress(newItems, nextChecks)
      saveEntryChecklistChecks(tripId, entry.id, nextChecks)
      // 저장이 끝난 뒤 다시 읽는다 — 먼저 읽으면 지우기 전 snapshot 이 와서 지운 항목이 화면에 되살아날 수 있음
      enqueueArchivePatch({
        items: newItems,
        checklistProgressPercent: progressN,
        checklistSavedAt: new Date().toISOString(),
      })
        .catch(() => null)
        .then(() => onArchiveMutated?.())
    }
    setLocalItems(newItems)
    setChecks(nextChecks)
    onItemsChange?.(newItems)
  }, [isPreview, tripId, entry.id, items, setChecks, onArchiveMutated, onItemsChange, enqueueArchivePatch])

  const confirmDeleteSingleItem = useCallback((item) => setDeleteItemConfirm(item), [])

  const doDeleteSingleItem = useCallback(() => {
    if (!deleteItemConfirm) return
    const id = String(deleteItemConfirm.id)
    const newItems = items.filter((it) => String(it.id) !== id)
    const nextChecks = {}
    for (const it of newItems) nextChecks[String(it.id)] = Boolean(checks[String(it.id)])
    persistItemsAndChecks(newItems, nextChecks)
    trackEvent('edit_del', { trip_id: tripId, count: 1 })
    setDeleteItemConfirm(null)
  }, [deleteItemConfirm, items, checks, persistItemsAndChecks, tripId])

  const saveSectionEdit = useCallback(() => {
    if (!editingSection || !sectionEditDraft) return
    const { bagKey, categoryValue } = editingSection
    const rowById = new Map(sectionEditDraft.rows.map((r) => [String(r.id), r]))
    const newItems = items.map((it) => {
      const id = String(it.id)
      const row = rowById.get(id)
      if (!row) return it
      if ((it.category ?? '_misc') !== categoryValue) return it
      if (bagKey != null && resolveBaggageSection(it) !== bagKey) return it
      return {
        ...it,
        title: (row.title ?? '').trim() || it.title,
        description: (row.description ?? '').trim(),
        detail: (row.detail ?? '').trim(),
      }
    })
    if (!isPreview) {
      const progressN = calcProgress(newItems, checks)
      saveEntryChecklistChecks(tripId, entry.id, checks)
      enqueueArchivePatch({
        items: newItems,
        checklistProgressPercent: progressN,
        checklistSavedAt: new Date().toISOString(),
      })
      for (const r of sectionEditDraft.rows) {
        const id = String(r.id)
        const sub =
          [(r.detail ?? '').trim(), (r.description ?? '').trim()].filter(Boolean).join(' — ') ||
          (r.title ?? '').trim()
        patchSavedItemContent(tripId, id, { title: (r.title ?? '').trim(), subtitle: sub })
      }
    }
    setLocalItems(newItems)
    onItemsChange?.(newItems)
    trackEvent('edit_text', { item_id: sectionEditDraft.rows[0]?.id, trip_id: tripId })
    setSectionEditModalOpen(false)
    setEditingSection(null)
    setSectionEditDraft(null)
  }, [editingSection, sectionEditDraft, items, tripId, entry.id, checks, isPreview, onItemsChange, enqueueArchivePatch])

  const performSave = useCallback(async () => {
    if (isPreview) {
      setSaveConfirmOpen(false)
      onSaveIntent?.()
      return
    }
    setIsSaving(true)
    try {
      const persisted = {}
      for (const it of items) persisted[String(it.id)] = Boolean(checks[String(it.id)])
      saveEntryChecklistChecks(tripId, entry.id, persisted)
      for (const it of items) setSavedItemChecked(tripId, String(it.id), Boolean(checks[String(it.id)]))
      cancelPendingOrderSave() // 아래 저장에 최신 순서가 들어감
      await enqueueArchivePatch({
        items,
        checksState: persisted,
        checklistProgressPercent: progress,
        checklistSavedAt: new Date().toISOString(),
      })
      window.dispatchEvent(new CustomEvent('guide-archive-checklist-saved', {
        detail: { tripId: String(tripId), entryId: String(entry.id), progress },
      }))
      setSaveConfirmOpen(false)
      const checklistStatus = progress === 100 ? 'completed' : progress > 0 ? 'preparing' : 'not_started'
      navigate('/guide-archives', { state: { activeTab: checklistStatus } })
    } catch (err) {
      console.error('[performSave] 저장 실패:', err)
    } finally {
      setIsSaving(false)
    }
  }, [tripId, entry.id, items, checks, progress, navigate, isPreview, onSaveIntent, cancelPendingOrderSave, enqueueArchivePatch])

  const handleTempSave = useCallback(async () => {
    if (isPreview) {
      onItemsChange?.(items)
      setTempSaved(true)
      window.setTimeout(() => setTempSaved(false), 2000)
      return
    }
    setIsSaving(true)
    try {
      saveEntryChecklistChecks(tripId, entry.id, checks)
      cancelPendingOrderSave() // 아래 저장에 최신 순서가 들어감
      await enqueueArchivePatch({
        items,
        checksState: checks,
        checklistProgressPercent: progress,
        checklistSavedAt: new Date().toISOString(),
      })
      setTempSaved(true)
      window.setTimeout(() => setTempSaved(false), 2000)
    } catch (err) {
      console.error('[handleTempSave] 저장 실패:', err)
    } finally {
      setIsSaving(false)
    }
  }, [tripId, entry.id, items, checks, progress, isPreview, onItemsChange, cancelPendingOrderSave, enqueueArchivePatch])

  // ── 공통 리스트 props ─────────────────────────────────
  const checklistListProps = {
    sortableDisabled: dndLocked,
    checks,
    actors,
    handleToggle,
    onEditItem: openSectionEditorForSingleItem,
    onDeleteItem: confirmDeleteSingleItem,
    onMoveUp: handleMoveUp,
    onMoveDown: handleMoveDown,
    // 개인/공동 짐 협업 메타 — 게스트/프리뷰에서는 비활성
    itemMeta: collabEnabled ? itemMeta : {},
    tripMembers: collabEnabled ? tripMembers : [],
    myUserId,
    onScopeToggle: collabEnabled ? handleScopeToggle : undefined,
    onAssign: collabEnabled ? handleAssign : undefined,
  }

  // ── 렌더 ──────────────────────────────────────────────
  if (total === 0) {
    return (
      <>
        <GuideArchiveSaveConfirmModal open={saveConfirmOpen} isSaving={isSaving} onConfirm={performSave} onClose={() => setSaveConfirmOpen(false)} />
        <div className="mx-auto max-w-2xl px-5 pb-36 pt-10 text-center md:px-4 md:pb-28">
          <p className="text-lg font-bold text-gray-900">담긴 준비물이 없습니다</p>
          <p className="mt-2 text-sm leading-relaxed text-gray-600">
            맞춤 여행 준비 탐색에서 필요한 항목을 저장하면 여기에서 하나씩 체크할 수 있어요.
          </p>
          <Link
            to={`/trips/${tripId}/search`}
            className="mt-6 inline-flex rounded-2xl bg-amber-400 px-6 py-3 text-sm font-bold text-gray-900 shadow-sm transition-all hover:bg-amber-500 hover:shadow-md active:scale-[0.98]"
          >
            준비물 검색하러 가기
          </Link>
        </div>
        <GuideArchiveBottomBar isSaving={isSaving} tempSaved={tempSaved} navBarVisible={navBarVisible} onTempSave={handleTempSave} onComplete={() => setSaveConfirmOpen(true)} />
      </>
    )
  }

  return (
    <>
      <GuideArchiveSaveConfirmModal open={saveConfirmOpen} isSaving={isSaving} onConfirm={performSave} onClose={() => setSaveConfirmOpen(false)} />
      <div className="mx-auto max-w-3xl px-5 pb-36 pt-5 md:px-4 md:pb-28 md:pt-6">
        <GuideArchiveChecklistHeader title={title} dateLine={dateLine} companions={companions} travelStyles={travelStyles} onSaveTitle={titleEditable ? handleSaveTitle : undefined} onEditTrip={onEditTrip} />

        <GuideArchiveProgressCard checkedCount={checkedCount} total={total} progress={progress} />

        <GuideChecklistCategoryFilter
          viewBasis={viewBasis}
          onViewBasisChange={setViewBasisAndReset}
          suppliesCategory={suppliesCategory}
          onSuppliesCategoryChange={setSuppliesCategory}
          baggageSection={baggageSection}
          onBaggageSectionChange={setBaggageSection}
        />

        <div className="mb-4 hidden w-full max-w-full flex-wrap items-center gap-x-3 gap-y-3 md:flex">
          <p className="min-w-0 flex-1 text-sm font-semibold text-gray-700 md:text-base">
            {viewBasis === VIEW_BASIS_SUPPLIES ? (
              <>
                <span className="text-slate-700">
                  {suppliesCategory === 'all'
                    ? '전체 유형'
                    : CATEGORIES.find((c) => c.value === suppliesCategory)?.label}
                </span>
                <span className="ml-1.5 tabular-nums text-gray-900">{visibleChecklistItemCount}</span>개
              </>
            ) : (
              <>
                <span className="text-teal-900">
                  {baggageSection === 'all' ? '전체 구간' : BAGGAGE_SECTION_LABEL[baggageSection]}
                </span>
                <span className="ml-1.5 tabular-nums text-gray-900">{visibleChecklistItemCount}</span>개
              </>
            )}
          </p>
        </div>

        <div className="mb-6 flex w-full max-w-full flex-wrap items-center gap-x-3 gap-y-3">
          {sectionEditModalOpen ? (
            <p className="w-full text-sm text-gray-500 sm:max-w-md">수정 창을 닫은 뒤 다른 섹션을 선택할 수 있어요.</p>
          ) : directAddModalOpen ? (
            <p className="w-full text-sm text-gray-500 sm:max-w-md">직접 추가 창을 닫으면 다시 이 화면을 사용할 수 있어요.</p>
          ) : (
            <div className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-2 gap-y-3">
              {!isPreview && (
                <Link
                  to={`/trips/${tripId}/search?archiveEntry=${encodeURIComponent(entry.id)}`}
                  className="inline-flex shrink-0 items-center rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-bold text-gray-900 shadow-sm transition-all hover:bg-amber-500 hover:shadow-md active:scale-[0.98]"
                >
                  필수품 추가
                </Link>
              )}
              <button
                type="button"
                onClick={openDirectAddModal}
                className="shrink-0 rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-sm font-bold text-teal-900 shadow-sm transition-colors hover:bg-teal-100/90"
              >
                직접 추가
              </button>
            </div>
          )}
        </div>

        <DndContext
          sensors={dndSensors}
          accessibility={dndAccessibility}
          collisionDetection={closestCorners}
          onDragStart={handleGuideArchiveDragStart}
          onDragCancel={handleGuideArchiveDragCancel}
          onDragEnd={handleGuideArchiveDragEndWithOverlay}
        >
          <div className="space-y-10">
            {viewBasis === VIEW_BASIS_SUPPLIES
              ? <SuppliesView sections={suppliesViewSections} firstHintCategory={firstSuppliesCategoryForHint} total={total} checklistListProps={checklistListProps} />
              : <BaggageView sections={visibleSectionsByBaggage} firstHintBagKey={firstVisibleBagKeyForHint} total={total} effectiveItemCategory={effectiveItemCategory} checklistListProps={checklistListProps} />
            }

            {effectiveItemCategory === 'all' && directAddSectionItems.length > 0 ? (
              <div className="mt-10 space-y-6">
                <SectionHeaderWithHint
                  title={GUIDE_USER_DIRECT_SECTION_LABEL}
                  showHint={(viewBasis === VIEW_BASIS_BAGGAGE ? visibleSectionsByBaggage.length === 0 : suppliesViewSections.length === 0) && total > 0}
                />
                <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm md:p-5">
                  <GuideArchiveSectionDndList
                    droppableId={buildGuideArchiveDirectDroppableId()}
                    list={directAddSectionItems}
                    {...checklistListProps}
                  />
                </div>
              </div>
            ) : null}
          </div>

          <DragOverlay adjustScale={false} dropAnimation={GUIDE_ARCHIVE_DROP_ANIMATION}>
            {activeDragItem && !dndLocked ? (
              <div
                className="box-border max-w-[calc(100vw-2.5rem)]"
                style={activeDragRect?.width ? { width: activeDragRect.width } : undefined}
              >
                <GuideArchiveChecklistDragPreview item={activeDragItem} checks={checks} />
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      </div>

      <GuideChecklistSectionEditModal
        open={sectionEditModalOpen}
        draft={sectionEditDraft}
        onDraftChange={setSectionEditDraft}
        onSave={saveSectionEdit}
        onClose={cancelSectionEditor}
      />

      <GuideChecklistDirectAddModal
        open={directAddModalOpen}
        draft={directAddDraft}
        onDraftChange={setDirectAddDraft}
        onSubmit={submitDirectAdd}
        onClose={cancelDirectAdd}
        sectionLabel={GUIDE_USER_DIRECT_SECTION_LABEL}
      />

      <GuideArchiveBottomBar
        isSaving={isSaving}
        tempSaved={tempSaved}
        navBarVisible={navBarVisible}
        onTempSave={handleTempSave}
        onComplete={() => setSaveConfirmOpen(true)}
      />

      {/* 하단 안내 토스트 — 실시간 변경 토스트(top-16)와 같은 톤, 위치만 아래로 분리 */}
      {notice && (
        <div className="pointer-events-none fixed bottom-28 left-1/2 z-[90] w-max max-w-[calc(100vw-2.5rem)] -translate-x-1/2 rounded-full bg-teal-900/90 px-4 py-2 text-center text-xs font-bold text-white shadow-lg">
          {notice}
        </div>
      )}

      <GuideArchiveDeleteItemModal
        item={deleteItemConfirm}
        onConfirm={doDeleteSingleItem}
        onClose={() => setDeleteItemConfirm(null)}
      />
    </>
  )
}
