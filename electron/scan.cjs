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
  // Which fonts the text really uses, weighted by how much text: headings and everything.
  const fontUse = {}, headUse = {}
  let fn = 0
  for (const el of document.querySelectorAll('body *')) {
    if (++fn > 5000) break
    let len = 0
    for (const c of el.childNodes) if (c.nodeType === 3) len += c.textContent.trim().length
    if (len < 2) continue
    const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue
    const f = getComputedStyle(el).fontFamily
    fontUse[f] = (fontUse[f] || 0) + len
    if (/^H[1-3]$/.test(el.tagName) || /hero|title|heading|logo|brand/i.test(String(el.className))) headUse[f] = (headUse[f] || 0) + len * (el.tagName === 'H1' ? 3 : 1)
  }
  const loadedFonts = [...new Set([...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/["']/g, '').trim()))]
  const fontFiles = performance.getEntriesByType('resource').map((e) => e.name).filter((u) => /\\.(woff2?|ttf|otf)(\\?|#|$)/i.test(u)).slice(0, 40)
  const fontFaces = []
  for (const sheet of document.styleSheets) {
    let rules; try { rules = sheet.cssRules } catch { continue }
    for (const r of rules) if (r.constructor.name === 'CSSFontFaceRule') {
      const src = r.style.getPropertyValue('src')
      const m = src.match(/url\\(["']?([^"')]+\\.woff2[^"')]*)["']?\\)/) || src.match(/url\\(["']?([^"')]+\\.(?:woff|ttf|otf)[^"')]*)["']?\\)/)
      if (m) fontFaces.push({ family: r.style.getPropertyValue('font-family').replace(/["']/g, '').trim(), weight: r.style.getPropertyValue('font-weight'), style: r.style.getPropertyValue('font-style'), range: r.style.getPropertyValue('unicode-range'), url: abs(m[1]) })
    }
  }
  const googleFonts = [...document.querySelectorAll('link[href*="fonts.googleapis.com"]')].map((l) => l.href)
  const links = [...document.querySelectorAll('a[href]')].map((a) => abs(a.getAttribute('href'))).filter(Boolean)
  const text = (document.body?.innerText || '').replace(/\\n{3,}/g, '\\n\\n').trim()
  return {
    url: location.href, title: document.title, siteName: meta('meta[property="og:site_name"]'), description: meta('meta[name="description"]') || meta('meta[property="og:description"]'),
    themeColor: meta('meta[name="theme-color"]'), ogImage: abs(meta('meta[property="og:image"]')), icons, logoImgs, colors,
    fonts: { heading: fam(document.querySelector('h1, h2')), body: fam(document.body), use: fontUse, headUse, loaded: loadedFonts, files: fontFiles }, fontFaces: fontFaces.slice(0, 40), googleFonts, links, text,
  }
})()`

// Runs inside the scanned page after EXTRACT. Reads the site's look: which
// background colours cover the page, what text sits on them, and how its
// cards, buttons, header and hero are styled. Plain data only.
const DESIGN = `(async () => {
  const vw = innerWidth, vh = innerHeight
  const op = (c) => { if (!c || c.indexOf('rgb') !== 0) return null; const p = c.slice(c.indexOf('(') + 1, c.indexOf(')')).split(',').map(parseFloat); if (p.length > 3 && p[3] < 0.85) return null; return 'rgb(' + p.slice(0, 3).map(Math.round).join(',') + ')' }
  const isImg = (e) => ['IMG', 'VIDEO', 'CANVAS', 'PICTURE', 'IFRAME'].includes(e.tagName)
  const rootBg = op(getComputedStyle(document.body).backgroundColor) || op(getComputedStyle(document.documentElement).backgroundColor) || 'rgb(255,255,255)'
  const bgOf = (el) => {
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      if (isImg(e)) return 'image'
      const cs = getComputedStyle(e)
      if (e !== document.body && e !== document.documentElement && cs.backgroundImage.indexOf('url(') >= 0) return 'image'
      const c = op(cs.backgroundColor); if (c) return c
    }
    return rootBg
  }
  const bump = (o, k, n) => { o[k] = (o[k] || 0) + (n || 1) }
  const areas = {}, firstScreen = {}
  const H = Math.max(document.documentElement.scrollHeight, vh)
  const stops = Math.min(6, Math.ceil(H / vh))
  for (let s = 0; s < stops; s++) {
    scrollTo(0, s * vh); await new Promise((r) => setTimeout(r, 150))
    for (let y = 0; y < 14; y++) for (let x = 0; x < 20; x++) {
      const el = document.elementFromPoint((x + 0.5) * vw / 20, (y + 0.5) * vh / 14)
      if (!el) continue
      const c = bgOf(el); bump(areas, c); if (s === 0) bump(firstScreen, c)
    }
  }
  scrollTo(0, 0); await new Promise((r) => setTimeout(r, 150))
  const pairs = {}
  let n = 0
  for (const el of document.querySelectorAll('p, li, h1, h2, h3, span, a, td')) {
    if (++n > 1500) break
    const t = (el.innerText || '').trim(); if (t.length < 3) continue
    const ink = op(getComputedStyle(el).color); if (!ink) continue
    const bg = bgOf(el); if (bg !== 'image') bump(pairs, bg + '|' + ink, t.length > 20 ? 2 : 1)
  }
  const cards = []; n = 0
  for (const el of document.querySelectorAll('div, section, article, li, a, form, aside')) {
    if (++n > 5000 || cards.length >= 80) break
    const r = el.getBoundingClientRect(); if (r.width < 160 || r.width > vw * 0.75 || r.height < 90 || r.height > 900) continue
    const cs = getComputedStyle(el)
    const bg = op(cs.backgroundColor), shadow = cs.boxShadow !== 'none', border = parseFloat(cs.borderTopWidth) > 0 ? op(cs.borderTopColor) : null
    if (!bg && !shadow && !border) continue
    const under = bgOf(el.parentElement); if (under === 'image') continue
    if (bg && bg === under && !shadow && !border) continue
    cards.push({ bg: bg || under, under, radius: parseFloat(cs.borderTopLeftRadius) || 0, shadow, border })
  }
  const buttons = []; n = 0
  for (const el of document.querySelectorAll('button, a, [role=button], input[type=submit]')) {
    if (++n > 2000 || buttons.length >= 60) break
    const r = el.getBoundingClientRect(); if (r.width < 50 || r.width > 420 || r.height < 26 || r.height > 90) continue
    const cs = getComputedStyle(el); const bg = op(cs.backgroundColor); if (!bg) continue
    const under = bgOf(el.parentElement); if (bg === under) continue
    buttons.push({ bg, ink: op(cs.color), radius: parseFloat(cs.borderTopLeftRadius) || 0, h: Math.round(r.height), upper: cs.textTransform === 'uppercase', weight: parseInt(cs.fontWeight) || 400, top: r.top + scrollY < vh * 1.2, under })
  }
  let header = null
  const hdr = [...document.querySelectorAll('header, nav, [class*=header i], [class*=navbar i], [id*=header i]')].find((e) => { const r = e.getBoundingClientRect(); return r.top < 40 && r.width > vw * 0.7 && r.height > 30 && r.height < 220 })
  if (hdr) { const a = [...hdr.querySelectorAll('a')].find((x) => (x.innerText || '').trim().length > 1); header = { bg: bgOf(hdr), ink: op(getComputedStyle(a || hdr).color) } }
  const h1 = [...document.querySelectorAll('h1, h2')].find((e) => { const r = e.getBoundingClientRect(); return r.top < vh * 1.4 && r.height > 0 && (e.innerText || '').trim().length > 2 })
  let tagline = ''
  if (h1) {
    const top = h1.getBoundingClientRect().top
    const p = [...document.querySelectorAll('p')].find((x) => { const t = (x.innerText || '').trim(); const r = x.getBoundingClientRect(); return t.length > 25 && t.length < 260 && r.top >= top && r.top < vh * 1.6 })
    tagline = p ? p.innerText.trim() : ''
  }
  let heroImage = null, best = 0
  for (const el of document.querySelectorAll('img, picture img, section, div, header, figure')) {
    const r = el.getBoundingClientRect(); if (r.top > vh * 0.9 || r.bottom < 60 || r.width < vw * 0.35 || r.height < 220) continue
    let src = null
    if (el.tagName === 'IMG') src = el.currentSrc || el.src
    else { const bi = getComputedStyle(el).backgroundImage; const i = bi.indexOf('url('); if (i >= 0) src = bi.slice(i + 4, bi.indexOf(')', i)).split('"').join('').split("'").join('') }
    if (!src || src.indexOf('data:image/svg') === 0 || src.slice(-4).toLowerCase() === '.svg') continue
    const area = Math.min(r.width, vw) * Math.min(r.height, vh)
    if (area > best) { best = area; try { heroImage = new URL(src, location.href).href } catch {} }
  }
  return { areas, firstScreen, pairs, cards, buttons, header, title: h1 ? h1.innerText.trim().slice(0, 140) : '', tagline: tagline.slice(0, 240), heroImage }
})()`

// Runs inside the page before anything is read. Takes away things that aren't the business's own:
// website-builder badges ("Edit with Lovable", "Made with Wix"), cookie banners and chat bubbles.
// Their colours, logos and words would otherwise be read as the business's.
const STRIP = `(() => {
  // Builder badges and links: always taken out.
  const always = [
    '#lovable-badge', 'a[href*="lovable.dev"]', 'a[href*="wix.com"]', '#WIX_ADS', '[id^="WIX_ADS"]', '.w-webflow-badge', '#__framer-badge-container',
    'a[href*="bolt.new"]', 'a[href*="base44.com"]', 'a[href*="replit.com"]', 'a[href*="bubble.io"]', 'a[href*="squarespace.com"]', '#preview-bar-iframe', '#shopify-pc__banner',
    '#onetrust-consent-sdk', '#CybotCookiebotDialog', '#intercom-container', '.intercom-lightweight-app', '#hubspot-messages-iframe-container', '#crisp-chatbox',
  ]
  // Cookie banners, chat bubbles and other badges: only when they float over the page (a bakery's "cookies" section stays).
  const floating = ['[id*="cookie" i]', '[class*="cookie" i]', '[id*="consent" i]', '[class*="consent" i]', '[id*="gdpr" i]', '[id*="badge" i]', '[class*="badge" i]', '[id^="tawk"]', 'iframe', '[id*="chat" i]', '[class*="chat" i]']
  const floats = (e) => { for (let x = e; x && x !== document.body; x = x.parentElement) { const p = getComputedStyle(x).position; if (p === 'fixed' || p === 'sticky') return true } return false }
  let n = 0
  const drop = (q, test) => { let els = []; try { els = document.querySelectorAll(q) } catch { return } for (const e of els) { if (e === document.body || e === document.documentElement || e.querySelector('main, h1, nav')) continue; if (test && !test(e)) continue; e.remove(); n++ } }
  for (const q of always) drop(q)
  for (const q of floating) drop(q, floats)
  return n
})()`

// Waits until a page built with JavaScript has drawn real words (a blank root div first, then the page).
const HAS_TEXT = `(() => { const t = (document.body && document.body.innerText || '').replace(/\\s+/g, ' ').trim(); return t.length })()`
async function waitText(win, ms = 8000) {
  const end = Date.now() + ms
  let last = -1
  while (Date.now() < end) {
    const n = await win.webContents.executeJavaScript(HAS_TEXT).catch(() => 0)
    if (n > 60 && n === last) return n
    last = n
    await new Promise((r) => setTimeout(r, 500))
  }
  return last
}

const PAGE_TEXT = `(() => ({ url: location.href, title: document.title, text: (document.body?.innerText || '').replace(/\\n{3,}/g, '\\n\\n').trim() }))()`

function load(win, url, timeout = PAGE_TIMEOUT, soft = false) {
  return new Promise((resolve, reject) => {
    // A page that never finishes loading (a slow advert or chat script) usually has its words already: keep going with them.
    const t = setTimeout(() => (soft ? resolve() : reject(new Error('timeout'))), timeout)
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

const GENERIC = /^(serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-sans-serif|ui-serif|ui-monospace|-apple-system|blinkmacsystemfont|segoe ui|segoe ui variable.*|roboto|helvetica neue|helvetica|arial|times new roman|times|georgia|inherit|initial|apple color emoji|segoe ui emoji|segoe ui symbol|noto color emoji)$/i
const families = (stack) => String(stack || '').split(',').map((f) => f.replace(/["']/g, '').trim()).filter(Boolean)
const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '')

// The font a stack really shows: the first one the page actually has (loaded,
// or declared with @font-face). A name the page lists but never loads is skipped.
function realFamily(stack, have) {
  const list = families(stack)
  return list.find((f) => have.has(norm(f)) && !GENERIC.test(f)) || null
}
function pickFamily(use, have, fallbackStack) {
  const ranked = Object.entries(use || {}).sort((a, b) => b[1] - a[1])
  for (const [stack] of ranked) { const f = realFamily(stack, have); if (f) return f }
  return realFamily(fallbackStack, have) || families(fallbackStack).find((f) => !GENERIC.test(f)) || null
}

const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36' }
const covers = (range) => !range || String(range).split(',').some((r) => { const m = r.trim().match(/^U\+([\da-f?]+)(?:-([\da-f]+))?$/i); if (!m) return false; const a = parseInt(m[1].replace(/\?/g, '0'), 16), b = m[2] ? parseInt(m[2], 16) : parseInt(m[1].replace(/\?/g, 'f'), 16); return a <= 0x61 && b >= 0x7a }) // has basic latin letters

async function googleFont(family) {
  const q = encodeURIComponent(family).replace(/%20/g, '+')
  for (const spec of [`${q}:wght@100..900`, `${q}:wght@400;700`, q]) {
    try {
      const r = await net.fetch(`https://fonts.googleapis.com/css2?family=${spec}&display=swap`, { headers: UA })
      if (!r.ok) continue
      const css = await r.text()
      // Each face is "/* subset */ @font-face { ... }": take the plain latin one.
      const faces = [...css.matchAll(/\/\*\s*([\w-]+)\s*\*\/\s*@font-face\s*\{([^}]*)\}/g)].map((m) => ({ subset: m[1], body: m[2] }))
      const face = faces.find((f) => f.subset === 'latin' && /font-style:\s*normal/.test(f.body)) || faces.find((f) => f.subset === 'latin') || (faces.length ? null : { body: css })
      const url = face && (face.body.match(/url\((https:[^)]+\.woff2)\)/) || [])[1]
      if (url) { const d = await fetchDataUrl(url, 900_000); if (d) return d }
    } catch {}
  }
  return null
}

async function getFont(family, first, weight) {
  if (!family || GENERIC.test(family)) return null
  const n = norm(family)
  // 1) the site's own @font-face, the latin part, nearest weight
  const faces = first.fontFaces.filter((f) => norm(f.family) === n && !/italic/i.test(f.style || '') && covers(f.range))
  const w = (f) => { const v = parseInt(String(f.weight)) || (/bold/i.test(f.weight) ? 700 : 400); return Math.abs(v - weight) - (/\.woff2/i.test(f.url) ? 1 : 0) }
  for (const f of faces.sort((a, b) => w(a) - w(b))) { const d = await fetchDataUrl(f.url, 900_000); if (d) return { family, data: d } }
  // 2) font files the page downloaded whose name matches
  for (const u of (first.fonts.files || []).filter((x) => norm(decodeURIComponent(x.split('/').pop() || '')).includes(n))) { const d = await fetchDataUrl(u, 900_000); if (d) return { family, data: d } }
  // 3) Google Fonts
  const g = await googleFont(family)
  if (g) return { family, data: g }
  return { family, data: null }
}

// Website builders' own icons, shown when the business hasn't added one. Never the business's logo.
const DEFAULT_ICON = /(lovable\.(dev|app)\/(favicon|icon)|lovable-uploads\/.*lovable|wix\.com\/favicon|wixstatic\.com\/.*(wix-?logo|default)|squarespace[^/]*\/universal\/default-favicon|website-files\.com\/img\/(favicon|webclip)|framerusercontent\.com\/.*framer|framer\.com\/(images\/)?favicon|cdn\.shopify\.com\/.*shopify-logo|s\.w\.org\/|wp-includes\/images\/w-logo|bolt\.new\/favicon|base44\.com\/(favicon|logo)|replit\.com\/(public\/)?(icons|favicon)|vite\.svg$|\/placeholder\.svg$)/i

async function pickLogo(first) {
  const cands = []
  for (const i of first.icons) {
    const size = parseInt((i.sizes || '').split('x')[0]) || (/apple/.test(i.rel) ? 180 : 32)
    cands.push({ url: i.href, score: size + (/apple/.test(i.rel) ? 40 : 0) + (/\.svg/.test(i.href) ? 60 : 0) })
  }
  for (const l of first.logoImgs) cands.push({ url: l.src, score: 150 + Math.min(l.w, 300) / 10 })
  cands.sort((a, b) => b.score - a.score)
  for (const c of cands.filter((x) => !DEFAULT_ICON.test(x.url))) { const d = await fetchDataUrl(c.url, 600_000); if (d && /^data:image\//.test(d)) return d }
  return null
}

// rgb(...) keys -> hex, so the stored design is small and easy to read
const toHex = (c) => { const v = parse(c); return v ? '#' + v.map((x) => Math.round(x).toString(16).padStart(2, '0')).join('') : c }
const hexKeys = (o) => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k === 'image' ? k : toHex(k), v]))
async function tidyDesign(d) {
  const pairs = {}
  for (const [k, v] of Object.entries(d.pairs || {})) { const [a, b] = k.split('|'); const key = toHex(a) + '|' + toHex(b); pairs[key] = (pairs[key] || 0) + v }
  const heroImage = d.heroImage && /^https?:/.test(d.heroImage) ? await fetchDataUrl(d.heroImage, 5_000_000) : null
  return {
    areas: hexKeys(d.areas), firstScreen: hexKeys(d.firstScreen), pairs,
    cards: (d.cards || []).map((c) => ({ ...c, bg: toHex(c.bg), under: toHex(c.under), border: c.border ? toHex(c.border) : null })),
    buttons: (d.buttons || []).map((b) => ({ ...b, bg: toHex(b.bg), ink: b.ink ? toHex(b.ink) : null, under: toHex(b.under) })),
    header: d.header ? { bg: d.header.bg === 'image' ? 'image' : toHex(d.header.bg), ink: d.header.ink ? toHex(d.header.ink) : null } : null,
    title: d.title || '', tagline: d.tagline || '',
    heroImage: heroImage && /^data:image\/(jpeg|png|webp|gif|avif)/.test(heroImage) ? heroImage : null,
  }
}

const ABN_RE = /ABN[:\s]*((?:\d\s?){11})/i
const STATES = ['NSW', 'VIC', 'QLD', 'WA', 'SA', 'TAS', 'ACT', 'NT']

// Sites built on app platforms (Lovable, Vercel, Netlify...) can sit behind the platform's own
// sign-in page. That page has the platform's colours, logo and font, not the business's, so
// none of it may be taken as the business's brand.
const PLATFORMS = [
  ['Lovable', /(^|\.)lovable\.(dev|app)$/], ['Vercel', /(^|\.)vercel\.(com|app)$/], ['Netlify', /(^|\.)netlify\.(com|app)$/],
  ['Replit', /(^|\.)(replit\.(com|app|dev)|repl\.co)$/], ['Bubble', /(^|\.)bubble\.(io|is)$/], ['Webflow', /(^|\.)webflow\.(com|io)$/],
  ['Framer', /(^|\.)framer\.(com|app|website)$/], ['Wix', /(^|\.)wix(site)?\.com$/], ['Squarespace', /(^|\.)squarespace\.com$/],
  ['Base44', /(^|\.)base44\.(com|app)$/], ['Bolt', /(^|\.)bolt\.(new|host)$/], ['Zite', /(^|\.)zite\.(com|app)$/],
  ['Cloudflare', /(^|\.)cloudflareaccess\.com$/], ['Google', /^accounts\.google\.com$/], ['Microsoft', /^login\.microsoftonline\.com$/],
]
const AUTH_HOST = /(^|\.)(lovable\.dev|vercel\.com|netlify\.com|replit\.com|bubble\.io|webflow\.com|framer\.com|wix\.com|squarespace\.com|base44\.com|zite\.com|cloudflareaccess\.com|accounts\.google\.com|login\.microsoftonline\.com|auth0\.com|clerk\.accounts\.dev)$/
const NAMES = 'Lovable|Vercel|Netlify|Replit|Bubble|Webflow|Framer|Wix|Squarespace|Base44|Bolt|Zite|Cloudflare'
const WALL_TEXT = new RegExp(`\\b(sign|log)\\s?in\\s(to|with)\\s(${NAMES})\\b|\\bcontinue with (${NAMES})\\b|vercel authentication|password[- ]protected|this (site|page|preview|project|app) is (private|password protected)|request access to (this|the) (project|app|preview)|enter (the )?store using password|this store is password protected|opening soon.{0,80}password|this site is (private|password.protected|not (yet )?published)|site (is )?(under )?maintenance mode|enter (the |a )?password to (view|access|see) (this|the) (site|page)`, 'i')

/** The platform whose sign-in page we landed on instead of the business's site, or null. */
function platformWall(start, first) {
  const from = start.hostname.replace(/^www\./, '')
  let to = from
  try { to = new URL(first.url).hostname.replace(/^www\./, '') } catch {}
  const label = from.split('.')[0].toLowerCase()
  const nameOf = (host) => (PLATFORMS.find(([, re]) => re.test(host)) || [])[0]
  // 1) On a platform's own site (sent there, or the owner gave its link, such as lovable.dev/projects/...).
  if (AUTH_HOST.test(to)) return nameOf(to) || 'a sign-in page'
  if (AUTH_HOST.test(from)) return nameOf(from) || 'a sign-in page'
  // 2) The page says it's a platform sign-in or a private preview.
  const head = `${first.title || ''} ${first.siteName || ''} ${String(first.text || '').slice(0, 1200)}`
  const m = head.match(WALL_TEXT)
  if (m) return (m[0].match(new RegExp(NAMES, 'i')) || [])[0]?.replace(/^./, (c) => c.toUpperCase()) || nameOf(to) || nameOf(from) || 'a sign-in page'
  // 3) The page is just the platform's own page (title "Lovable") on a business's address.
  const t = String(first.siteName || first.title || '').trim().toLowerCase()
  const plat = PLATFORMS.find(([n]) => n.toLowerCase() === t)
  if (plat && label !== t) return plat[0]
  return null
}

// Pages the reader never opens: they act (sign out, add to cart) or only list tags, dates and search results.
const SKIP_PATH = /(log-?out|sign-?out|\/cart\b|\/checkout|\/basket|add-to-cart|\/wp-admin|\/wp-login|\/feed\b|\/tag\/|\/category\/|\/author\/|\/search\b|\/page\/\d|\/\d{4}\/\d{2}\/|\/cdn-cgi\/|mailto:|tel:)/i
// Titles and descriptions that come from a website builder's starter page, not the business.
const GENERIC_TITLE = /^(home|home ?page|welcome|index|untitled|untitled site|my (site|website|app|store|shop)|site title|new site|document|loading\.*|lovable( app| generated project)?|vite \+ react( \+ ts)?|vite app|react app|create next app|next\.js|bolt|base44( app)?|replit|webflow|wix|squarespace|framer|shopify|wordpress|just another wordpress site|coming soon|under construction)$/i
const GENERIC_DESC = /^(lovable generated project|web site created using create-react-app|generated by create next app|created with bolt|built with (lovable|bolt|base44|webflow|framer)|just another wordpress site|my wordpress blog)\.?$/i

/** The business's name from the page: the site name, else the useful part of the title ("Home | Acme Homes" -> "Acme Homes"). */
function siteNameOf(first, start) {
  const fromHost = nameFromHost(start.hostname)
  const site = String(first.siteName || '').trim()
  if (site && !GENERIC_TITLE.test(site)) return site
  const parts = String(first.title || '').split(/\s[|\-–—·:]\s/).map((x) => x.trim()).filter((x) => x && !GENERIC_TITLE.test(x))
  // A title made of a slogan and the name: prefer the part that looks like the web address.
  const host = start.hostname.replace(/^www\./, '').split('.')[0].toLowerCase().replace(/[^a-z0-9]/g, '')
  const byHost = parts.find((x) => x.toLowerCase().replace(/[^a-z0-9]/g, '').includes(host) || host.includes(x.toLowerCase().replace(/[^a-z0-9]/g, '')))
  const pick = byHost || parts.find((x) => x.length <= 40) || ''
  return (pick || fromHost).slice(0, 60)
}

/** Not the business's website at all: a parked or for-sale domain, a host's error page or a bot check. Returns a plain reason, or ''. */
function notARealSite(first) {
  const t = `${first.title || ''} ${String(first.text || '').slice(0, 1500)}`.toLowerCase()
  if (/this domain (is|may be) for sale|buy this domain|domain (is )?parked|parked free|parkingcrew|sedoparking|this domain has (expired|been registered)/.test(t)) return 'That address is a parked or for-sale domain, not a website yet. Check the address, or skip this step.'
  if (/(site|deployment|project|page) not found|404 not found|there isn.t a github pages site here|no such app|this site can.t be reached|application error|502 bad gateway|503 service unavailable|website is (currently )?(offline|unavailable)|dns_probe/.test(t) && String(first.text || '').length < 600) return 'That website isn’t showing a page right now (it says it can’t be found or is down). Check the address, or try again later.'
  if (/just a moment|checking your browser|verify you are human|attention required.{0,20}cloudflare|ddos protection/.test(t) && String(first.text || '').length < 600) return 'That website has a robot check that stops us reading it. You can skip this step and add your details yourself.'
  return ''
}

/** "monee.lovable.app" or "www.monee.com.au" -> "Monee" */
const nameFromHost = (host) => { const l = host.replace(/^www\./, '').split('.')[0] || host; return l.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) }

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
    await load(win, start.href, PAGE_TIMEOUT, true)
    await waitText(win)
    await win.webContents.executeJavaScript(STRIP).catch(() => 0)
    const first = await win.webContents.executeJavaScript(EXTRACT)
    const notSite = notARealSite(first)
    if (notSite) throw new Error(notSite)
    const wall = platformWall(start, first)
    if (wall) {
      // Behind a sign-in: nothing on this page belongs to the business.
      progress({ step: 'done' })
      return { url: start.href, name: AUTH_HOST.test(start.hostname.replace(/^www\./, '')) ? '' : nameFromHost(start.hostname), description: '', abn: '', state: '', colors: [], font: null, logo: null, design: null, pages: [], scannedAt: new Date().toISOString(), wall }
    }
    let look = null
    try { look = await Promise.race([win.webContents.executeJavaScript(DESIGN), new Promise((r) => setTimeout(() => r(null), 12000))]) } catch {}
    const origin = new URL(first.url).origin
    progress({ step: 'reading', pages: 1, title: first.title })

    const pages = [{ url: first.url, title: first.title, text: first.text.slice(0, MAX_TEXT) }]
    const seen = new Set([(() => { try { const x = new URL(first.url); return x.origin + x.pathname.replace(/\/$/, '') + (x.hash.startsWith('#/') ? x.hash : '') } catch { return first.url } })()])
    // Same site only, and never pages that act (sign out, cart, checkout) or are just lists of tags and dates.
    const pageKey = (u) => { const x = new URL(u); return x.origin + x.pathname.replace(/\/$/, '') + (x.hash.startsWith('#/') ? x.hash : '') }
    const queue = [...new Set(first.links)]
      .filter((u) => { try { const x = new URL(u); return x.origin === origin && !/\.(pdf|jpg|jpeg|png|gif|svg|zip|mp4|webp|xml|txt|ics)$/i.test(x.pathname) && !SKIP_PATH.test(x.pathname + x.hash) } catch { return false } })
      .map(pageKey)
      .filter((u, i, a) => a.indexOf(u) === i && !seen.has(u))
      .sort((a, b) => (PRIORITY.test(b) ? 1 : 0) - (PRIORITY.test(a) ? 1 : 0))
    const deadline = Date.now() + 45000
    for (const u of queue) {
      if (pages.length >= MAX_PAGES || Date.now() > deadline) break
      seen.add(u)
      try {
        await load(win, u, 8000, true)
        await waitText(win, 4000)
        await win.webContents.executeJavaScript(STRIP).catch(() => 0)
        const p = await win.webContents.executeJavaScript(PAGE_TEXT)
        if (p.text && p.text.length > 80) pages.push({ url: p.url, title: p.title, text: p.text.slice(0, MAX_TEXT) })
        progress({ step: 'reading', pages: pages.length, title: p.title })
      } catch {}
    }

    progress({ step: 'brand' })
    const colors = pickColors(first.colors, first.themeColor).map(([r, g, b]) => '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join(''))
    const have = new Set([...(first.fonts.loaded || []), ...first.fontFaces.map((f) => f.family)].map(norm))
    for (const g of first.googleFonts) { const m = String(g).match(/family=([^&:]+)/g) || []; m.forEach((x) => have.add(norm(decodeURIComponent(x.slice(7).replace(/\+/g, ' '))))) }
    const bodyFamily = pickFamily(first.fonts.use, have, first.fonts.body)
    const headingFamily = pickFamily(first.fonts.headUse, have, first.fonts.heading) || bodyFamily
    const font = await getFont(headingFamily, first, 700) || await getFont(bodyFamily, first, 400)
    const bodyFont = bodyFamily && bodyFamily !== headingFamily ? await getFont(bodyFamily, first, 400) : font
    const logo = await pickLogo(first)
    const design = look ? await tidyDesign(look) : null
    if (design) design.bodyFont = bodyFont && bodyFont.family ? bodyFont : null

    const all = pages.map((p) => p.text).join('\n')
    const abn = (all.match(ABN_RE)?.[1] || '').replace(/\D/g, '')
    const stateCounts = STATES.map((s) => [s, (all.match(new RegExp(`\\b${s}\\b`, 'g')) || []).length]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])
    const name = siteNameOf(first, start)

    progress({ step: 'done' })
    return {
      url: first.url, name, description: GENERIC_DESC.test(first.description || '') ? '' : first.description, abn: abn.length === 11 ? abn : '', state: stateCounts.length === 1 ? stateCounts[0][0] : '',
      colors, font, logo, design, pages, scannedAt: new Date().toISOString(),
    }
  } finally {
    win.destroy()
    ses.clearStorageData().catch(() => {})
  }
}

/** A Google Font by name, as a data URL (the owner picks it in Settings). */
async function fontByName(name) {
  const family = String(name || '').trim().replace(/\s+/g, ' ')
  if (!/^[A-Za-z0-9 ]{2,40}$/.test(family)) throw new Error('Type a font name, like Fredoka')
  const data = await googleFont(family)
  if (!data) throw new Error('Couldn’t find that font on Google Fonts')
  return { family, data }
}

// The wide logo at the top of the website (e.g. the "JUNIOR JOBS" wordmark in the header), not the square app icon.
const WORDMARK = `(() => {
  const vw = innerWidth
  const out = []
  for (const i of document.querySelectorAll('img, svg')) {
    const r = i.getBoundingClientRect()
    if (r.width < 60 || r.height < 16 || r.top > 220 || r.left > vw * 0.6) continue
    const isImg = i.tagName === 'IMG'
    const w = isImg ? (i.naturalWidth || r.width) : r.width, h = isImg ? (i.naturalHeight || r.height) : r.height
    if (w / h < 1.6) continue
    const hint = /logo|brand/i.test((i.getAttribute('class') || '') + ' ' + (i.getAttribute('alt') || '') + ' ' + (i.id || '') + ' ' + (i.closest('a')?.getAttribute('href') || ''))
    const home = !!i.closest('a[href="/"], a[href="./"], a[href="' + location.origin + '/"], header, nav')
    let src = ''
    if (isImg) src = i.currentSrc || i.src
    else { const c = i.cloneNode(true); c.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); if (!c.getAttribute('width')) c.setAttribute('width', r.width); if (!c.getAttribute('height')) c.setAttribute('height', r.height); src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(c.outerHTML) }
    out.push({ src, score: (hint ? 100 : 0) + (home ? 60 : 0) - r.top / 4 - r.left / 20 + Math.min(r.width, 300) / 10 })
  }
  out.sort((a, b) => b.score - a.score)
  return out.slice(0, 3).map((x) => x.src)
})()`

/** True when the window shows a platform's sign-in page (or a page that isn't the business's site) instead of the business's site. */
async function wallHere(win, start) {
  const f = await win.webContents.executeJavaScript(`(() => ({ url: location.href, title: document.title, siteName: (document.querySelector('meta[property="og:site_name"]') || {}).content || '', text: (document.body && document.body.innerText || '').slice(0, 1500) }))()`).catch(() => null)
  if (!f) return false
  return !!platformWall(start, f) || !!notARealSite(f)
}

/** Reads just the wide header logo from a website's front page, as a data URL. */
async function siteWordmark(rawUrl) {
  let url = String(rawUrl || '').trim()
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url
  const start = new URL(url)
  if (!['http:', 'https:'].includes(start.protocol)) throw new Error('Only web addresses can be read')
  const ses = session.fromPartition('logo-' + Date.now())
  ses.setPermissionRequestHandler((_wc, _p, cb) => cb(false))
  ses.on('will-download', (e) => e.preventDefault())
  const win = new BrowserWindow({ show: false, width: 1280, height: 900, webPreferences: { session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false } })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.setAudioMuted(true)
  try {
    await load(win, start.origin + '/', PAGE_TIMEOUT, true)
    await waitText(win, 6000)
    // Behind a sign-in: the logo there is the platform's (e.g. Lovable's), never the business's.
    if (await wallHere(win, start)) return null
    await win.webContents.executeJavaScript(STRIP).catch(() => 0)
    let srcs = []
    for (let t = 0; t < 8 && !srcs.length; t++) { srcs = await win.webContents.executeJavaScript(WORDMARK); if (!srcs.length) await new Promise((r) => setTimeout(r, 700)) }
    for (const src of srcs) {
      if (src.startsWith('data:image/')) return src
      const d = await fetchDataUrl(src, 900_000)
      if (d && /^data:image\//.test(d)) return d
    }
    return null
  } finally {
    win.destroy()
    ses.clearStorageData().catch(() => {})
  }
}

// Where the website's own "Become a ..." / "Get started" / "Sign up" buttons take people (many have no link,
// so each one is pressed in a hidden window and the page it opens is noted).
const ENTRY_BUTTONS = `(() => {
  const re = /^(become|join|sign ?up|get started|start (now|earning|here)|register|create (an )?account)/i
  const seen = new Set(), out = []
  for (const el of document.querySelectorAll('a, button, [role="button"]')) {
    const t = (el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim()
    if (!t || t.length > 40 || !re.test(t) || seen.has(t.toLowerCase())) continue
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue
    seen.add(t.toLowerCase()); out.push(t)
  }
  return out.slice(0, 4)
})()`
async function siteEntries(rawUrl) {
  let url = String(rawUrl || '').trim()
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url
  const start = new URL(url)
  if (!['http:', 'https:'].includes(start.protocol)) throw new Error('Only web addresses can be read')
  const home = start.origin + '/'
  const ses = session.fromPartition('entry-' + Date.now())
  ses.setPermissionRequestHandler((_wc, _p, cb) => cb(false))
  ses.on('will-download', (e) => e.preventDefault())
  const win = new BrowserWindow({ show: false, width: 1280, height: 900, webPreferences: { session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false } })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.setAudioMuted(true)
  const wait = (ms) => new Promise((r) => setTimeout(r, ms))
  try {
    await load(win, home, PAGE_TIMEOUT, true)
    await waitText(win, 6000)
    if (await wallHere(win, start)) return []
    let labels = []
    for (let t = 0; t < 8 && !labels.length; t++) { labels = await win.webContents.executeJavaScript(ENTRY_BUTTONS); if (!labels.length) await wait(700) }
    const out = []
    for (const label of labels) {
      if (win.webContents.getURL().replace(/\/$/, '') !== home.replace(/\/$/, '')) { await load(win, home); await wait(1200) }
      const clicked = await win.webContents.executeJavaScript(`(() => { const want = ${JSON.stringify(label)}.toLowerCase(); for (const el of document.querySelectorAll('a, button, [role="button"]')) { const t = (el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim().toLowerCase(); if (t === want) { el.click(); return true } } return false })()`)
      if (!clicked) continue
      let to = ''
      for (let t = 0; t < 10; t++) { await wait(400); const u = win.webContents.getURL(); if (u && u.replace(/\/$/, '') !== home.replace(/\/$/, '')) { to = u; break } }
      // A welcome page that offers "Sign in" or "Sign up": go one step further, to the sign-up page
      // (e.g. Junior Jobs: Become a Junior -> /welcome -> Sign Up -> /join). Never the sign-in page.
      if (to) {
        await wait(1500)
        const href = await win.webContents.executeJavaScript(`(() => { for (const el of document.querySelectorAll('a[href]')) { const t = (el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim(); if (/^(sign ?up|create (an )?account|register|join( now)?)\\b/i.test(t) && !/sign ?in|log ?in/i.test(t)) return el.href } return '' })()`).catch(() => '')
        try { if (href && new URL(href).origin === start.origin && !/login|signin|sign-in|auth/i.test(new URL(href).pathname)) to = href } catch {}
      }
      try { if (to && new URL(to).origin === start.origin) out.push({ label, url: to.replace(/[?#].*$/, '') }) } catch {}
    }
    return out
  } finally {
    win.destroy()
    ses.clearStorageData().catch(() => {})
  }
}

module.exports = { scanSite, fontByName, siteWordmark, siteEntries, _test: { siteNameOf, notARealSite, platformWall, STRIP, DEFAULT_ICON, SKIP_PATH } }
