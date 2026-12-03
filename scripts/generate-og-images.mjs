/**
 * 링크 미리보기(og:image) 이미지 생성 — 1200×630 JPEG 를 public/og/ 에 만든다 (QA A10).
 *
 *   npm run og:images            # 전부
 *   npm run og:images -- curation # 이름에 'curation' 이 들어간 것만
 *
 * 한 번 만들어 커밋하는 파일이다. 빌드 때 돌지 않는다.
 * 여행 유형 결과 문구·이미지나 큐레이션 대표 사진을 바꾸면 다시 돌려 커밋할 것.
 * 어떤 페이지가 어떤 이미지를 쓰는지는 scripts/share-pages.mjs.
 */
import { chromium } from '@playwright/test'
import { mkdirSync, readFileSync, readdirSync } from 'fs'
import { dirname, join } from 'path'
import { fileURLToPath, pathToFileURL } from 'url'
import { COMBO_RESULTS, getComboResult } from '../src/data/travelStyleResults.js'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const PUBLIC = join(ROOT, 'public')
const OUT = join(PUBLIC, 'og')
const only = process.argv[2] ?? ''

const dataUrl = (rel) => {
  const ext = rel.split('.').pop()
  const mime = ext === 'webp' ? 'image/webp' : ext === 'svg' ? 'image/svg+xml' : 'image/png'
  return `data:${mime};base64,${readFileSync(join(PUBLIC, rel)).toString('base64')}`
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

const LOGO = dataUrl('logo-checkmate.png')
const FONT = 'https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css'

const page = (body) => `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="${FONT}">
<style>
  * { box-sizing: border-box; margin: 0; }
  body { width: 1200px; height: 630px; overflow: hidden; font-family: 'Pretendard Variable', Pretendard, 'Apple SD Gothic Neo', sans-serif; color: #04384a; word-break: keep-all; }
  .logo { height: 34px; width: auto; display: block; align-self: flex-start; }
</style></head><body>${body}</body></html>`

/** 기본 — 홈과 따로 정하지 않은 모든 페이지 */
function defaultCard() {
  return page(`
  <div style="display:flex;align-items:center;width:1200px;height:630px;padding:0 90px;background:linear-gradient(135deg,#e6fbff 0%,#effffb 55%,#fff7e6 100%)">
    <div style="flex:1">
      <img class="logo" src="${LOGO}" style="height:52px">
      <h1 style="margin-top:40px;font-size:62px;font-weight:800;line-height:1.2">AI 여행 체크리스트<br>자동 생성</h1>
      <p style="margin-top:26px;font-size:28px;font-weight:600;color:#3b6170;line-height:1.5">여행지·일정·동행자만 입력하면<br>빠진 준비물 없이 맞춤 체크리스트를 만들어 드려요</p>
    </div>
    <img src="${dataUrl('loading-mascot.png')}" style="height:420px;margin-left:40px">
  </div>`)
}

/** 여행 유형 테스트 첫 화면 */
function travelTestCard() {
  const pieces = ['pawn', 'rook', 'knight', 'bishop', 'queen', 'king']
  return page(`
  <div style="display:flex;flex-direction:column;justify-content:center;width:1200px;height:630px;padding:0 90px;background:linear-gradient(135deg,#e6fbff 0%,#effffb 100%)">
    <img class="logo" src="${LOGO}">
    <p style="margin-top:30px;font-size:28px;font-weight:700;color:#3db4dd">여행 유형 테스트 · 약 1분</p>
    <h1 style="margin-top:10px;font-size:64px;font-weight:800;line-height:1.2">나는 여행에서 어떤 유형일까?</h1>
    <p style="margin-top:18px;font-size:28px;font-weight:600;color:#3b6170">6개의 체스 말 × 9개의 여행 테마, 54가지 여행 스타일</p>
    <div style="display:flex;align-items:flex-end;gap:40px;margin-top:30px;height:200px">
      ${pieces.map((p) => `<img src="${dataUrl(`chess-pieces/${p}.png`)}" style="height:${p === 'pawn' ? 150 : p === 'king' || p === 'queen' ? 200 : 175}px">`).join('')}
    </div>
  </div>`)
}

/** 여행 유형 결과 — 공유 링크 /travel-style-test/result?r=theme_piece */
function comboCard(themeKey, pieceKey) {
  const r = getComboResult(themeKey, pieceKey)
  return page(`
  <div style="display:flex;align-items:center;width:1200px;height:630px;padding:0 70px 0 50px;background:linear-gradient(135deg,#e6fbff 0%,#effffb 100%)">
    <div style="flex:none;width:520px;height:520px;border-radius:44px;background:#fff;box-shadow:0 10px 40px rgba(4,56,74,.08);display:flex;align-items:center;justify-content:center">
      <img src="${dataUrl(r.image.slice(1))}" style="width:500px;height:500px">
    </div>
    <div style="flex:1;margin-left:56px">
      <img class="logo" src="${LOGO}">
      <p style="margin-top:30px;font-size:26px;font-weight:700;color:#3db4dd">나의 여행 유형은</p>
      <h1 style="margin-top:8px;font-size:46px;font-weight:800;line-height:1.25">${esc(r.theme.titlePrefix)}<br><span style="font-size:72px">${esc(r.piece.label)}</span></h1>
      <p style="margin-top:24px;font-size:30px;font-weight:700;color:#3b6170;line-height:1.4">“${esc(r.oneLiner)}”</p>
      <p style="margin-top:34px;display:inline-block;padding:12px 24px;border-radius:999px;background:#04384a;color:#fff;font-size:24px;font-weight:700">나도 테스트하기 →</p>
    </div>
  </div>`)
}

/** 큐레이션 글 — 대표 사진 위에 제목 */
function curationCard(data) {
  const hero = new URL(data.photos.hero)
  for (const [k, v] of Object.entries({ w: '1200', h: '630', fit: 'crop', q: '80', fm: 'jpg' })) hero.searchParams.set(k, v)
  hero.searchParams.delete('auto')
  const [line1, line2] = String(data.hero?.title ?? `${data.name} 여행\n완벽 준비 가이드`).split('\n')
  const subtitle = data.hero?.subtitle || `${data.name} 여행 전 꼭 알아야 할 필수 준비물과 현지 꿀팁`
  return page(`
  <div style="position:relative;width:1200px;height:630px;background:#04384a url('${hero}') center/cover">
    <div style="position:absolute;inset:0;background:linear-gradient(90deg,rgba(2,30,40,.85) 0%,rgba(2,30,40,.55) 55%,rgba(2,30,40,.1) 100%)"></div>
    <div style="position:relative;display:flex;flex-direction:column;justify-content:center;height:100%;padding:0 80px;color:#fff">
      <span style="align-self:flex-start;padding:10px 18px;border-radius:14px;background:#fff"><img class="logo" src="${LOGO}" style="height:28px"></span>
      <h1 style="margin-top:36px;font-size:68px;font-weight:800;line-height:1.2">${esc(data.flag ?? '')} ${esc(line1)}<br>${esc(line2 ?? '')}</h1>
      <p style="margin-top:24px;max-width:760px;font-size:28px;font-weight:600;line-height:1.5;color:#dff6fb">${esc(subtitle)}</p>
    </div>
  </div>`)
}

async function main() {
  const jobs = [
    ['default.jpg', defaultCard()],
    ['travel-style-test.jpg', travelTestCard()],
    ...Object.keys(COMBO_RESULTS).map((key) => {
      const [t, p] = key.split('_')
      return [`travel-style/${key}.jpg`, comboCard(t, p)]
    }),
  ]
  const curationDir = join(ROOT, 'src/data/curation')
  for (const f of readdirSync(curationDir).filter((f) => f.endsWith('.js') && f !== 'template.js')) {
    const data = (await import(pathToFileURL(join(curationDir, f)).href)).default
    jobs.push([`curation/${data.code}.jpg`, curationCard(data)])
  }

  const browser = await chromium.launch()
  const tab = await browser.newPage({ viewport: { width: 1200, height: 630 } })
  let n = 0
  for (const [name, html] of jobs.filter(([name]) => name.includes(only))) {
    await tab.setContent(html, { waitUntil: 'networkidle' })
    await tab.evaluate(() => document.fonts.ready)
    const path = join(OUT, name)
    mkdirSync(dirname(path), { recursive: true })
    await tab.screenshot({ path, type: 'jpeg', quality: 85 })
    n += 1
  }
  await browser.close()
  console.log(`og: ${n}장 → public/og/`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
