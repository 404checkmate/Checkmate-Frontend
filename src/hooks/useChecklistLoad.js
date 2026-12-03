import { useState, useEffect } from 'react'
import {
  generateChecklist,
  generateChecklistFromContext,
  listChecklistCandidates,
} from '@/api/checklists'
import { adaptGeneratedChecklist, SUPPLIES_SUB_CATEGORIES } from '@/utils/checklistAdapter'
import { loadActiveTripPlan } from '@/utils/tripPlanContextStorage'
import { buildContextInputFromPlan } from '@/utils/tripSearchUtils'
import { trackEvent } from '@/utils/analyticsTracker'

/**
 * @param {{ ignoreCuration?: boolean }} [options]
 *   ignoreCuration — 보관함 「필수품 추가」(재검색)처럼 이 여행의 후보 목록을 꼭 보여야 할 때 true.
 *   큐레이션 저장을 하다 만 탭엔 sessionStorage `curationSave` 가 남아, 그대로 두면 이 여행 항목 대신
 *   큐레이션 항목이 뜬다.
 */
export function useChecklistLoad(tripId, retryTick, prefetchedItems = null, { ignoreCuration = false } = {}) {
  const [loadState, setLoadState] = useState({ status: 'loading', fromApi: false })
  const [apiItems, setApiItems] = useState([])
  const [apiSummary, setApiSummary] = useState(null)

  useEffect(() => {
    let cancelled = false
    setLoadState({ status: 'loading', fromApi: false })

    const applyAdapted = (data, via) => {
      if (cancelled) return
      const adapted = adaptGeneratedChecklist(data)
      setApiItems(adapted.items)
      setApiSummary(adapted.summary)
      setLoadState({ status: 'ready', fromApi: true, via })
      trackEvent('search_items_loaded', {
        trip_id: tripId,
        via,
        total: adapted.items.length,
        from_template: adapted.summary?.fromTemplate ?? 0,
        from_llm: adapted.summary?.fromLlm ?? 0,
        llm_tokens: adapted.summary?.llmTokensUsed ?? 0,
        model: adapted.summary?.model ?? null,
      })
    }

    const applyFallback = (errorMessage) => {
      if (cancelled) return
      setApiItems([])
      setApiSummary(null)
      setLoadState({ status: 'fallback', fromApi: false, errorMessage: errorMessage || '알 수 없는 오류' })
    }

    ;(async () => {
      const plan = loadActiveTripPlan()
      const contextInput = buildContextInputFromPlan(plan)

      // 큐레이션 페이지에서 넘어온 경우: tripId 무관하게 처리 (로그인/비로그인 모두)
      const rawCuration = ignoreCuration ? null : sessionStorage.getItem('curationSave')
      if (rawCuration) {
        try {
          const { items: curationItems, countryName } = JSON.parse(rawCuration)

          const builtItems = curationItems.map((item, i) => ({
            id: `curation-${i}`,
            title: item.label,
            categoryCode: item.prepType || 'essentials',
            categoryLabel: item.cat,
            prepType: item.prepType || 'essentials',
            subCategory: SUPPLIES_SUB_CATEGORIES.has(item.prepType) ? item.prepType : undefined,
            baggageType: 'none',
            source: 'curation',
            isEssential: false,
            isSelected: true,
            isChecked: false,
          }))

          applyAdapted(
            {
              items: builtItems,
              sections: [],
              summary: {
                total: builtItems.length,
                fromTemplate: 0,
                fromLlm: 0,
                duplicatesRemoved: 0,
                llmTokensUsed: 0,
                model: null,
                cacheStatus: 'fresh',
              },
              context: { destination: countryName ?? '' },
            },
            'curation',
          )
          return
        } catch (e) {
          // 파싱 또는 API 실패 시 sessionStorage 제거 후 기존 플로우로 계속
          sessionStorage.removeItem('curationSave')
          console.warn('[useChecklistLoad] curation 플로우 실패, 기존 흐름으로 폴백:', e?.message ?? e)
        }
      }

      if (tripId === 'guest') {
        // 로딩 페이지에서 미리 가져온 데이터가 있으면 API 재호출 없이 즉시 사용
        if (prefetchedItems) {
          applyAdapted(prefetchedItems, 'context')
          return
        }
        if (contextInput) {
          try {
            const data = await generateChecklistFromContext(contextInput)
            applyAdapted(data, 'context')
          } catch (err) {
            if (cancelled) return
            console.warn('[useChecklistLoad] guest generateFromContext 실패:', err?.message ?? err)
            applyFallback(err?.response?.data?.message || err?.message)
          }
        } else {
          applyFallback('여행 정보가 없습니다. 처음부터 다시 시작해 주세요.')
        }
        return
      }

      try {
        const cachedData = await listChecklistCandidates(tripId)
        if (cachedData?.items?.length > 0) {
          applyAdapted(cachedData, 'db-cached')
          return
        }
      } catch (candidateErr) {
        if (candidateErr?.response?.status !== 404) {
          console.warn('[useChecklistLoad] listCandidates 실패, generate로 폴백:', candidateErr?.message ?? candidateErr)
        }
      }

      const tryContextFallback = async (reason) => {
        if (!contextInput) {
          if (import.meta.env.DEV) console.warn('[useChecklistLoad] context 재시도 불가 — 로컬 플랜 없음')
          return false
        }
        try {
          const data2 = await generateChecklistFromContext(contextInput)
          if (cancelled) return true
          applyAdapted(data2, 'context')
          return true
        } catch (ctxErr) {
          if (cancelled) return true
          console.warn(`[useChecklistLoad] context 재시도 실패 (${reason}):`, ctxErr?.message ?? ctxErr)
          const isTimeout = ctxErr?.code === 'ECONNABORTED' || ctxErr?.message?.includes('timeout')
          applyFallback(
            ctxErr?.response?.data?.message ||
            (isTimeout ? '서버 응답이 지연되고 있습니다. 잠시 후 다시 시도해 주세요.' : ctxErr?.message)
          )
          return true
        }
      }

      try {
        const data = await generateChecklist(tripId)
        if (Array.isArray(data?.items) && data.items.length > 0) {
          applyAdapted(data, 'trip')
          return
        }
        if (import.meta.env.DEV) {
          console.warn('[useChecklistLoad] generateChecklist items 비어 있음 — context로 재시도')
        }
        if (await tryContextFallback('empty-items')) return
        applyAdapted(data, 'trip')
      } catch (err1) {
        if (cancelled) return
        const status = err1?.response?.status
        // 여행이 없거나(404, 숫자가 아닌 id 는 400) 내 여행이 아니면(403) 화면에서 404 로 보낸다.
        // 예전엔 로컬 플랜으로 체크리스트를 대신 만들어, 없는 주소에서 다른 여행 항목이 보였다.
        if (status === 404 || status === 403 || status === 400) {
          setLoadState({ status: 'notFound', fromApi: false })
          return
        }
        console.warn('[useChecklistLoad] generateChecklist 실패:', err1?.message ?? err1)
        const isTimeout = err1?.code === 'ECONNABORTED' || err1?.message?.includes('timeout')
        applyFallback(
          err1?.response?.data?.message ||
          (isTimeout ? '서버 응답이 지연되고 있습니다. 잠시 후 다시 시도해 주세요.' : err1?.message)
        )
      }
    })()

    return () => { cancelled = true }
  }, [tripId, retryTick, prefetchedItems, ignoreCuration])

  return { loadState, setLoadState, apiItems, apiSummary }
}
