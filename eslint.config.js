import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', 'playwright-report', 'test-results']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
      parserOptions: {
        ecmaVersion: 'latest',
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
    },
    rules: {
      'no-unused-vars': ['error', { varsIgnorePattern: '^[A-Z_]', argsIgnorePattern: '^_' }],
      // storage 접근 등 실패해도 무시하는 catch {} 는 의도된 것.
      'no-empty': ['error', { allowEmptyCatch: true }],
      // React Compiler 용 권장 규칙. 이 프로젝트는 컴파일러를 쓰지 않고, 걸리는 곳은
      // "fetch 전에 loading=true", "경로가 바뀌면 메뉴 닫기" 같은 의도된 패턴이라 경고로만 둔다.
      'react-hooks/set-state-in-effect': 'warn',
    },
  },
  {
    // Node 에서 도는 설정·테스트 파일 (process, __dirname 등)
    files: ['*.config.js', 'e2e/**/*.js', 'scripts/**/*.js'],
    languageOptions: { globals: globals.node },
  },
  {
    // Playwright fixture 의 `use` 는 React 훅이 아니다.
    files: ['e2e/**/*.js'],
    rules: { 'react-hooks/rules-of-hooks': 'off' },
  },
])
