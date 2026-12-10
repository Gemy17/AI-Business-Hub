// Website scanner. Opens the business's site in a hidden, sandboxed window
// (so pages built with JavaScript render properly), reads its text, logo,
// brand colours and fonts, then reads a handful of its other pages.
const { BrowserWindow, net, session } = require('electron')

const MAX_PAGES = 10
const PAGE_TIMEOUT = 20000
const MAX_TEXT = 12000 // per page
const PRIORITY = /(about|faq|help|support|how|work|service|pricing|price|contact|safety|parent|team|terms|policy|privacy|jobs|join|sign|start)/i

// Runs inside the scanned page. Returns plain data only.
const EXTRACT = `(() => {
  const abs = (u) => { try { return new URL(u, location.href).href } catch { return null } }
  const meta = (sel) => document.querySelector(sel)?.getAttribute('content') || ''
  const icons = [...document.querySelectorAll('link[rel~="icon"], link[rel="apple-touch-icon"], link[rel="apple-touch-icon-precomposed"]')]
    .map((l) => ({ href: abs(l.getAttribute('href')), rel: l.rel, sizes: l.getAttribute('sizes') || '' })).filter((x) => x.href)
  const logoImgs = [...document.querySelectorAll('header img, nav img, a[href="/"] img, img[class*="logo" i], img[alt*="logo" i], img[id*="logo" i]')]
    .map((i) => ({ src: abs(i.currentSrc || i.src), w: i.naturalWidth, h: i.naturalHeight })).filter((x) => x.src).slice(0, 4)
  const colors = {}
  const add = (c, weight) => { if (!c || c === 'transparent' || c.startsWith('rgba(0, 0, 0, 0)')) return; colors[c] = (colors[c] || 0) + weight }
  for (const el of document.querySelectorAll('a, button, [class*="btn" i], [role="button"], header, nav, h1, h2, .hero, [class*="primary" i]')) {
    const cs = getComputedStyle(el)
    add(cs.backgroundColor, el.tagName === 'BUTTON' || /btn|primary/i.test(el.className) ? 4 : 1)
    if (el.tagName === 'A' || /^H[12]$/.test(el.tagName)) add(cs.color, 1)
  }
  const fam = (el) => el ? getComputedStyle(el).fontFamily : ''
  const fontFaces = []
  for (const sheet of document.styleSheets) {
    let rules; try { rules = sheet.cssRules } catch { continue }
    for (const r of rules) if (r.constructor.name === 'CSSFontFaceRule') {
      const m = r.style.getPropertyValue('src').match(/url\\(["']?([^"')]+)["']?\\)\\s*format\\(["']?woff2/)
      if (m) fontFaces.push({ family: r.style.getPropertyValue('font-family').replace(/["']/g, '').trim(), weight: r.style.getPropertyValue('font-weight'), url: abs(m[1]) })
    }
  }
  const googleFonts = [...document.querySelectorAll('link[href*="fonts.googleapis.com"]')].map((l) => l.href)
  const links = [...document.querySelectorAll('a[href]')].map((a) => abs(a.getAttribute('href'))).filter(Boolean)
  const text = (document.body?.innerText || '').replace(/\\n{3,}/g, '\\n\\n').trim()
  return {
    url: location.href, title: document.title, siteName: meta('meta[property="og:site_name"]'), description: meta('meta[name="description"]') || meta('meta[property="og:description"]'),
    themeColor: meta('meta[name="theme-color"]'), ogImage: abs(meta('meta[property="og:image"]')), icons, logoImgs, colors,
    fonts: { heading: fam(document.querySelector('h1, h2')), body: fam(document.body) }, fontFaces: fontFaces.slice(0, 40), googleFonts, links, text,
  }
})()`

const PAGE_TEXT = `(() => ({ url: location.href, title: document.title, text: (document.body?.innerText || '').replace(/\\n{3,}/g, '\\n\\n').trim() }))()`

function load(win, url, timeout = PAGE_TIMEOUT) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), timeout)
    win.webContents.once('did-finish-load', () => { clearTimeout(t); setTimeout(resolve, 1200) })
    win.webContents.once('did-fail-load', (_e, code, desc, _u, isMain) => { if (isMain) { clearTimeout(t); reject(new Error(desc || String(code))) } })
    win.loadURL(url).catch(() => {})
  })
}

async function fetchDataUrl(url, maxBytes) {
  try {
    const r = await net.fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 AIBusinessHub' } })
    if (!r.ok) return null
    const type = (r.headers.get('content-type') || '').split(';')[0] || 'application/octet-stream'
    const buf = Buffer.from(await r.arrayBuffer())
    if (buf.length > maxBytes || buf.length < 50) return null
    return `data:${type};base64,${buf.toString('base64')}`
  } catch { return null }
}

// rgb(a) string -> [r,g,b] or null
const parse = (c) => { const m = String(c).match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/); if (!m || (m[4] !== undefined && +m[4] < 0.5)) return null; return [+m[1], +m[2], +m[3]] }
const hexToRgb = (h) => { const m = String(h).trim().match(/^#?([\da-f]{6}|[\da-f]{3})$/i); if (!m) return null; let x = m[1]; if (x.length === 3) x = x.split('').map((c) => c + c).join(''); return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16)) }
const sat = ([r, g, b]) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b); return mx === 0 ? 0 : (mx - mn) / mx }

function pickColors(colors, themeColor) {
  const scored = Object.entries(colors).map(([c, n]) => ({ rgb: parse(c), n })).filter((x) => x.rgb && sat(x.rgb) > 0.25 && Math.max(...x.rgb) > 40)
  const merged = []
  for (const s of scored.sort((a, b) => b.n - a.n)) {
    const near = merged.find((m) => m.rgb.every((v, i) => Math.abs(v - s.rgb[i]) < 24))
    if (near) near.n += s.n; else merged.push({ ...s })
  }
  merged.sort((a, b) => b.n - a.n)
  const theme = hexToRgb(themeColor)
  const list = merged.map((m) => m.rgb)
  if (theme && sat(theme) > 0.25) list.unshift(theme)
  const out = []
  for (const c of list) if (!out.some((o) => o.every((v, i) => Math.abs(v - c[i]) < 24))) out.push(c)
  return out.slice(0, 4)
}

const firstFamily = (f) => String(f || '').split(',')[0].replace(/["']/g, '').trim()
const GENERIC = /^(serif|sans-serif|system-ui|-apple-system|blinkmacsystemfont|segoe ui|arial|helvetica|times new roman|inherit|ui-sans-serif)$/i

async function getFont(family, fontFaces, googleFonts) {
  if (!family || GENERIC.test(family)) return null
  // 1) the site's own @font-face (woff2)
  const face = fontFaces.find((f) => f.family.toLowerCase() === family.toLowerCase() && /^(600|700|bold|normal|400|)$/.test(String(f.weight).trim())) || fontFaces.find((f) => f.family.toLowerCase() === family.toLowerCase())
  if (face) { const d = await fetchDataUrl(face.url, 400_000); if (d) return { family, data: d } }
  // 2) Google Fonts
  try {
    const cssUrl = googleFonts[0] && googleFonts[0].includes(encodeURIComponent(family).replace(/%20/g, '+')) ? googleFonts[0] : `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family).replace(/%20/g, '+')}:wght@600&display=swap`
    const css = await (await net.fetch(cssUrl, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130 Safari/537.36' } })).text()
    const blocks = css.split('@font-face').filter((b) => /latin/.test(b) && !/latin-ext/.test(b))
    const m = (blocks[0] || css).match(/url\((https:[^)]+\.woff2)\)/)
    if (m) { const d = await fetchDataUrl(m[1], 400_000); if (d) return { family, data: d } }
  } catch {}
  return { family, data: null }
}

async function pickLogo(first) {
  const cands = []
  for (const i of first.icons) {
    const size = parseInt((i.sizes || '').split('x')[0]) || (/apple/.test(i.rel) ? 180 : 32)
    cands.push({ url: i.href, score: size + (/apple/.test(i.rel) ? 40 : 0) + (/\.svg/.test(i.href) ? 60 : 0) })
  }
  for (const l of first.logoImgs) cands.push({ url: l.src, score: 150 + Math.min(l.w, 300) / 10 })
  cands.sort((a, b) => b.score - a.score)
  for (const c of cands) { const d = await fetchDataUrl(c.url, 600_000); if (d && /^data:image\//.test(d)) return d }
  return null
}

const ABN_RE = /ABN[:\s]*((?:\d\s?){11})/i
const STATES = ['NSW', 'VIC', 'QLD', 'WA', 'SA', 'TAS', 'ACT', 'NT']

async function scanSite(rawUrl, progress) {
  let url = String(rawUrl || '').trim()
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url
  const start = new URL(url)
  if (!['http:', 'https:'].includes(start.protocol)) throw new Error('Only web addresses can be scanned')

  const ses = session.fromPartition('scan-' + Date.now()) // throwaway, nothing kept
  ses.setPermissionRequestHandler((_wc, _p, cb) => cb(false))
  ses.on('will-download', (e) => { e.preventDefault(); win.webContents.emit('did-fail-load', {}, -3, 'download', '', true) })
  const win = new BrowserWindow({ show: false, width: 1280, height: 900, webPreferences: { session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false, javascript: true, offscreen: false } })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.setAudioMuted(true)
  try {
    progress({ step: 'opening', url: start.href })
    await load(win, start.href)
    const first = await win.webContents.executeJavaScript(EXTRACT)
    const origin = new URL(first.url).origin
    progress({ step: 'reading', pages: 1, title: first.title })

    const pages = [{ url: first.url, title: first.title, text: first.text.slice(0, MAX_TEXT) }]
    const seen = new Set([first.url.replace(/[#?].*$/, '').replace(/\/$/, '')])
    const queue = [...new Set(first.links)]
      .filter((u) => { try { const x = new URL(u); return x.origin === origin && !/\.(pdf|jpg|jpeg|png|gif|svg|zip|mp4|webp)$/i.test(x.pathname) } catch { return false } })
      .map((u) => u.replace(/[#?].*$/, '').replace(/\/$/, ''))
      .filter((u, i, a) => a.indexOf(u) === i && !seen.has(u))
      .sort((a, b) => (PRIORITY.test(b) ? 1 : 0) - (PRIORITY.test(a) ? 1 : 0))
    const deadline = Date.now() + 45000
    for (const u of queue) {
      if (pages.length >= MAX_PAGES || Date.now() > deadline) break
      seen.add(u)
      try {
        await load(win, u, 8000)
        const p = await win.webContents.executeJavaScript(PAGE_TEXT)
        if (p.text && p.text.length > 80) pages.push({ url: p.url, title: p.title, text: p.text.slice(0, MAX_TEXT) })
        progress({ step: 'reading', pages: pages.length, title: p.title })
      } catch {}
    }

    progress({ step: 'brand' })
    const colors = pickColors(first.colors, first.themeColor).map(([r, g, b]) => '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join(''))
    const headingFamily = firstFamily(first.fonts.heading)
    const bodyFamily = firstFamily(first.fonts.body)
    const font = await getFont(headingFamily, first.fontFaces, first.googleFonts) || await getFont(bodyFamily, first.fontFaces, first.googleFonts)
    const logo = await pickLogo(first)

    const all = pages.map((p) => p.text).join('\n')
    const abn = (all.match(ABN_RE)?.[1] || '').replace(/\D/g, '')
    const stateCounts = STATES.map((s) => [s, (all.match(new RegExp(`\\b${s}\\b`, 'g')) || []).length]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])
    const name = (first.siteName || first.title.split(/\s[|\-–—·:]\s/)[0] || start.hostname.replace(/^www\./, '')).trim()

    progress({ step: 'done' })
    return {
      url: first.url, name, description: first.description, abn: abn.length === 11 ? abn : '', state: stateCounts.length === 1 ? stateCounts[0][0] : '',
      colors, font, logo, pages, scannedAt: new Date().toISOString(),
    }
  } finally {
    win.destroy()
    ses.clearStorageData().catch(() => {})
  }
}

module.exports = { scanSite }
