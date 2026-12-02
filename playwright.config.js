import { defineConfig, devices } from '@playwright/test'

/**
 * 실서비스 스모크 테스트. 기본 대상은 운영 사이트이고, SMOKE_BASE_URL 로 바꿀 수 있다.
 *   npm run test:smoke
 *   SMOKE_BASE_URL=http://localhost:5173 npm run test:smoke
 *
 * 지표 오염 방지: 테스트 브라우저의 지표 이벤트와 Vercel Analytics 요청은 e2e/fixtures.js 에서 막는다.
 */
export default defineConfig({
  testDir: './e2e',
  // Render 무료 인스턴스는 잠들어 있다가 첫 요청에 30~60초 걸릴 수 있다.
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: process.env.SMOKE_BASE_URL || 'https://www.checkmate-v.com',
    locale: 'ko-KR',
    timezoneId: 'Asia/Seoul',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
