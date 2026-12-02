import { test, expect } from './fixtures.js'

/** 선택 패널 안의 '확인' 버튼 — 패널이 여러 개 겹쳐 있어 기준 요소에서 가장 가까운 것을 고른다. */
const confirmNear = (locator) =>
  locator
    .locator('xpath=ancestor::*[.//button[normalize-space()="확인"]][1]')
    .getByRole('button', { name: '확인', exact: true })

test('홈: 화면과 여행지 목록(백엔드 기준 데이터)이 뜬다', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveTitle(/CHECKMATE/)
  await expect(page.getByRole('heading', { level: 1, name: '떠나기 전, 놓치는 건 없도록' })).toBeVisible()
  // 인기 여행지 버튼은 백엔드 /api/master/* 응답으로 채워진다.
  await expect(page.getByRole('button', { name: '도쿄', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: '검색', exact: true })).toBeDisabled()
})

test('게스트 체험: 조건을 고르고 검색하면 체크리스트(기본+AI 추천)가 나온다', async ({ page }) => {
  await page.goto('/')

  // 1) 나라 — 고르면 날짜 패널이 바로 열린다.
  await page.getByRole('button', { name: /여행 국가/ }).click()
  await page.getByRole('button', { name: '도쿄', exact: true }).click()

  // 2) 날짜 — 달력이 두 달을 보여 주므로 두 번째 달의 10~14일 (항상 미래).
  await page.getByRole('button', { name: '10', exact: true }).last().click()
  await page.getByRole('button', { name: '14', exact: true }).last().click()
  await confirmNear(page.getByText('여행 날짜를 선택해 주세요')).click()

  // 3) 추가 여행지(선택 사항) 건너뛰기
  await confirmNear(page.getByText('건너뛰어도 괜찮아요')).click()

  // 4) 동행인 · 5) 여행 스타일
  const solo = page.getByRole('button', { name: '혼자', exact: true })
  await solo.click()
  await confirmNear(solo).click()
  const healing = page.getByRole('button', { name: '힐링', exact: true })
  await healing.click()
  await confirmNear(healing).click()

  const search = page.getByRole('button', { name: '검색', exact: true })
  await expect(search).toBeEnabled()
  const generated = page.waitForResponse(
    (res) => res.url().includes('/api/checklists/generate-from-context') && res.request().method() === 'POST',
    { timeout: 90_000 },
  )
  await search.click()

  expect((await generated).status(), 'generate-from-context 응답').toBeLessThan(400)
  await expect(page).toHaveURL(/\/trips\/guest\/search/, { timeout: 90_000 })
  await expect(page.getByRole('heading', { level: 1, name: '도쿄 여행 체크리스트' })).toBeVisible()
  // 기본 템플릿 항목 + OpenAI 추천 항목(MATE 추천)이 둘 다 있어야 한다.
  await expect(page.getByText('여권, 여권 복사본').filter({ visible: true }).first()).toBeVisible()
  await expect(page.getByText('MATE 추천').filter({ visible: true }).first()).toBeVisible()
})

test.describe('로그인', () => {
  for (const [label, provider] of [
    ['Google로 시작하기', 'google'],
    ['Kakao로 시작하기', 'kakao'],
  ]) {
    test(`${label} 버튼이 Supabase 소셜 로그인으로 보낸다`, async ({ page }) => {
      // 실제 Google/Kakao 화면까지는 가지 않는다: Supabase authorize 요청이 나가는 것만 확인하고 끊는다.
      await page.route(/\/auth\/v1\/authorize/, (route) => route.abort())
      await page.goto('/login')

      const authorize = page.waitForRequest(/\/auth\/v1\/authorize/)
      await page.getByRole('button', { name: label }).click()
      const url = new URL((await authorize).url())

      expect(url.searchParams.get('provider')).toBe(provider)
      expect(url.searchParams.get('redirect_to') ?? '').toContain('/auth/callback')
    })
  }
})
