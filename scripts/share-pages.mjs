/**
 * 링크 미리보기용 HTML — 빌드 끝에 dist/index.html 을 복사해 페이지마다 제목·설명·og:image 만 바꾼다 (QA A10).
 *
 * 카카오톡·슬랙 같은 미리보기 봇은 JS 를 돌리지 않아 SPA 의 index.html 메타만 본다.
 * 그래서 모든 링크가 같은 미리보기였다. 여기서 만든 파일을 vercel.json rewrites 가 해당 주소에 내준다.
 * 화면은 그대로 같은 SPA 다 (같은 JS·CSS, 주소창도 원래 주소).
 *
 *   /travel-style-test/result?r=food_king → dist/share/travel-style/food_king.html
 *   /travel-style-test                    → dist/share/travel-style-test.html
 *   /curation/japan                       → dist/share/curation/japan.html
 *
 * 이미지는 public/og/ (scripts/generate-og-images.mjs 로 만들어 커밋).
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'fs'
import { dirname, join, resolve } from 'path'
import { pathToFileURL } from 'url'
import { COMBO_RESULTS, getComboResult } from '../src/data/travelStyleResults.js'

export const SITE = 'https://www.checkmate-v.com'

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

/**
 * index.html 의 메타를 바꾼 사본. 바꿀 태그가 없으면 빌드를 멈춘다 (조용히 기본 미리보기로 나가는 것보다 낫다).
 * <title> 은 그대로 둔다 — 앱이 탭 제목을 바꾸지 않아서, 바꾸면 공유 링크로 들어와 다른 화면으로 가도 그 제목이 남는다.
 */
export function withMeta(html, { title, description, image, url }) {
  const tags = [
    ['name', 'description', description],
    ['property', 'og:title', title],
    ['property', 'og:description', description],
    ['property', 'og:image', `${SITE}${image}`],
    ['property', 'og:url', `${SITE}${url}`],
    ['name', 'twitter:image', `${SITE}${image}`],
  ]
  let out = html
  for (const [attr, key, value] of tags) {
    const re = new RegExp(`<meta\\s[^>]*${attr}="${key.replace('.', '\\.')}"[^>]*>`)
    if (!re.test(out)) throw new Error(`[share-pages] index.html 에 <meta ${attr}="${key}"> 가 없음`)
    out = out.replace(re, () => `<meta ${attr}="${key}" content="${esc(value)}" />`)
  }
  return out
}

/** 페이지 목록: [dist 안 경로, 메타] */
export async function sharePages(root) {
  const pages = [
    [
      'share/travel-style-test.html',
      {
        title: '나는 여행에서 어떤 유형일까? | CHECKMATE 여행 유형 테스트',
        description: '6개의 여행 유형을 바탕으로 54가지 여행 스타일을 테스트해 보세요. 약 1분, 로그인 없이 바로.',
        image: '/og/travel-style-test.jpg',
        url: '/travel-style-test',
      },
    ],
  ]
  for (const key of Object.keys(COMBO_RESULTS)) {
    const [themeKey, pieceKey] = key.split('_')
    const r = getComboResult(themeKey, pieceKey)
    if (!r) continue
    pages.push([
      `share/travel-style/${key}.html`,
      {
        // 결과 화면의 공유하기(navigator.share) 제목과 같은 문장
        title: `나의 여행 유형은 ${r.title}!`,
        description: `“${r.oneLiner}” — 체크메이트 여행 유형 테스트로 나의 여행 유형과 여행 궁합을 확인해 보세요.`,
        image: `/og/travel-style/${key}.jpg`,
        url: `/travel-style-test/result?r=${key}`,
      },
    ])
  }
  const curationDir = join(root, 'src/data/curation')
  for (const f of readdirSync(curationDir).filter((f) => f.endsWith('.js') && f !== 'template.js')) {
    const data = (await import(pathToFileURL(join(curationDir, f)).href)).default
    if (!data?.code) continue
    const ogImage = `/og/curation/${data.code}.jpg`
    pages.push([
      `share/curation/${data.code}.html`,
      {
        title: `${String(data.hero?.title ?? `${data.name} 여행 완벽 준비 가이드`).replace(/\s*\n\s*/g, ' ')} | CHECKMATE`,
        description: data.hero?.subtitle || `${data.name} 여행 전 꼭 알아야 할 필수 준비물과 현지 꿀팁을 모았습니다.`,
        image: existsSync(join(root, 'public', ogImage)) ? ogImage : '/og/default.jpg',
        url: `/curation/${data.code}`,
      },
    ])
  }
  return pages
}

/** vercel.json 의 큐레이션 rewrite 에 빠진 나라가 있으면 경고 (새 나라를 Notion 에 추가했을 때) */
function warnMissingRewrites(root, pages) {
  try {
    const vercel = readFileSync(join(root, 'vercel.json'), 'utf8')
    const listed = vercel.match(/\/curation\/:country\(([^)]*)\)/)?.[1]?.split('|') ?? []
    const missing = pages
      .map(([path]) => path.match(/^share\/curation\/(.+)\.html$/)?.[1])
      .filter((code) => code && !listed.includes(code))
    if (missing.length) {
      console.warn(`[share-pages] vercel.json 큐레이션 rewrite 에 없는 나라: ${missing.join(', ')} — 이 나라 링크는 기본 미리보기로 나감`)
    }
  } catch {
    // vercel.json 이 없으면 넘어감
  }
}

/** Vite 플러그인 — vite build 끝에 dist/share/ 를 만든다 (npm run build·CI 의 vite build 둘 다) */
export function sharePagesPlugin() {
  let root = process.cwd()
  let outDir = 'dist'
  return {
    name: 'checkmate-share-pages',
    apply: 'build',
    configResolved(config) {
      root = config.root
      outDir = resolve(config.root, config.build.outDir)
    },
    async closeBundle() {
      const html = readFileSync(join(outDir, 'index.html'), 'utf8')
      const pages = await sharePages(root)
      for (const [path, meta] of pages) {
        const dest = join(outDir, path)
        mkdirSync(dirname(dest), { recursive: true })
        writeFileSync(dest, withMeta(html, meta))
      }
      warnMissingRewrites(root, pages)
      console.log(`[share-pages] 링크 미리보기 HTML ${pages.length}개 → ${outDir}/share/`)
    },
  }
}
