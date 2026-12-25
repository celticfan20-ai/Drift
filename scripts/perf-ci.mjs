// The in-app Quick test, run headless. Build first: npm run build
//   npm run perf:ci                 Quick test (~3 min), exits 1 on anything BROKEN or WRONG
//   npm run perf:ci -- --full       the Full test
//   npm run perf:ci -- --all        what the Test everything button does
//   npm run perf:ci -- --only=globe/mars,station
// Software GL: speed is never judged here, only crashes, black screens, stuck loading, text and leaks.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { textReport, rankProblems } from '../src/lib/perf/checks.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dist = path.join(root, 'dist')
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').split('=')[1] ?? d
const all = process.argv.includes('--all'), full = process.argv.includes('--full')
const only = arg('only', '')
const port = Number(arg('port', 4180))

let chromium
try { ({ chromium } = await import('playwright')) } catch { ({ chromium } = await import('/opt/node-tools/node_modules/playwright/index.mjs')) }
if (!fs.existsSync(path.join(dist, 'index.html'))) { console.error('dist/ missing: run `npm run build` first'); process.exit(2) }

const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml', woff2: 'font/woff2' }
const server = http.createServer((req, res) => {
  let file = path.join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname))
  if (!file.startsWith(dist) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dist, 'index.html')
  res.writeHead(200, { 'content-type': MIME[file.split('.').pop()] || 'application/octet-stream' })
  fs.createReadStream(file).pipe(res)
}).listen(port)

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'] })
const page = await (await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true })).newPage()
await page.goto(`http://localhost:${port}/perf?autorun=${all ? 'all' : full ? 'full' : 'quick'}&ci=1${only ? `&only=${only}` : ''}`, { waitUntil: 'domcontentloaded' })
let report = null
try {
  await page.waitForFunction(() => window.__testReport, null, { timeout: (all ? 40 : full ? 15 : 6) * 60000, polling: 1000 })
  report = await page.evaluate(() => window.__testReport)
} catch (e) {
  const partial = await page.evaluate(() => JSON.parse(localStorage.getItem('drift.test') || 'null')).catch(() => null)
  console.error(`did not finish (${e.message.split('\n')[0]}); last screen: ${partial?.current}`)
}
await browser.close()
server.close()
if (!report) process.exit(1)
console.log(textReport(report))
fs.mkdirSync(path.join(root, 'docs/perf'), { recursive: true })
fs.writeFileSync(path.join(root, 'docs/perf/latest.txt'), `${textReport(report)}\n`)
process.exit(rankProblems(report.problems).some((p) => p.sev > 1) ? 1 : 0)
