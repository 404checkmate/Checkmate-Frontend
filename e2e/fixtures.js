import { test as base, expect } from '@playwright/test'

/**
 * 모든 스모크 테스트 공통:
 * - 우리 지표(/api/analytics/events)와 Vercel Analytics·Speed Insights 요청을 가로채 버린다.
 *   운영 사이트에 대고 돌리므로, 막지 않으면 테스트 방문이 관리자 대시보드 지표에 섞인다.
 * - 페이지에서 잡히지 않은 JS 오류가 나면 테스트를 실패시킨다.
 */
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.route(/\/api\/analytics\/events|\/_vercel\/(insights|speed-insights)\//, (route) =>
      route.fulfill({ status: 202, body: '' }),
    )
    const pageErrors = []
    page.on('pageerror', (err) => pageErrors.push(err.message))

    await use(page)

    expect(pageErrors, '페이지에서 잡히지 않은 JS 오류').toEqual([])
  },
})

export { expect }
