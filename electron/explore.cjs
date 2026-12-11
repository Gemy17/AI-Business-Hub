// Reads every page one type of user can see after signing in. No AI, only code.
//
// Works for any site, including web apps where the menu is a row of buttons
// (no links) and where tabs change what's on screen without changing the
// address. It:
//  1. reads the page addresses written in the site's own code (e.g. /parent/home),
//  2. visits each one in this user's signed-in session,
//  3. presses every menu and tab button (bottom bars, side bars, top bars, tab
//     rows) and records what each one shows,
//  4. follows links to more pages.
// It only looks: it never presses buttons inside forms, or anything that
// sounds like sign out, pay, delete, post, send, apply, switch and so on.
const { BrowserWindow } = require('electron')

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const RISKY = /log ?out|sign ?out|\b(delete|remove|cancel|pay|buy|checkout|purchase|subscribe|submit|send|apply|post|publish|confirm|report|block|leave|switch|reset|forgot|invite|share|donate|redeem|claim|withdraw|accept|decline|reject|approve|hire|book|call|install|download|upload|print|save|create|add|new|edit|start|link|close|unlink|deactivate|upgrade)\b|close account/i
const RISKY_PATH = /log-?out|sign-?out|delete|remove|cancel|pay|checkout|unsubscribe|reset|forgot|admin|\/api\/|callback|oauth|token|webhook|zite-auth|export|download/i
const LOGIN_PATH = /(log-?in|sign-?in|\/auth\b|welcome|register|sign-?up|session|sso|oauth|\/join\b)/i
const SETUP_PATH = /(complete-setup|onboarding|accept-terms|\/pin\/(entry|setup)|verify|finish-?setup|getting-started)/i

function run(wc, code, ms = 10000) {
  return Promise.race([wc.executeJavaScript(code), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))])
}
function waitLoad(wc, ms = 15000) {
  return new Promise((resolve) => {
    if (!wc.isLoading()) return resolve()
    const t = setTimeout(resolve, ms)
    wc.once('did-stop-loading', () => { clearTimeout(t); resolve() })
  })
}
async function go(win, url) {
  await win.loadURL(url).catch(() => {})
  await waitLoad(win.webContents)
  await settleDom(win.webContents)
}
// Waits until the page stops changing (apps draw after loading).
async function settleDom(wc, max = 6000) {
  let last = -1, same = 0
  const end = Date.now() + max
  await sleep(500)
  while (Date.now() < end) {
    const n = await run(wc, 'document.body ? document.body.innerText.length + document.querySelectorAll("*").length : 0', 3000).catch(() => -1)
    if (n === last && n > 0) { if (++same >= 2) break } else same = 0
    last = n
    await sleep(350)
  }
}

// Runs inside the page: what someone can see and press, plus the menu buttons to try.
const READ = `(() => {
  const vis = (el) => { const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false; const cs = getComputedStyle(el); return cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.05 }
  const clean = (s) => String(s || '').replace(/\\s+/g, ' ').trim()
  const label = (el) => clean(el.getAttribute('aria-label') || el.innerText || el.getAttribute('placeholder') || el.getAttribute('title') || el.getAttribute('alt') || el.value || '').slice(0, 80)
  const esc = (v) => String(v).replace(/"/g, '\\\\"')
  const okId = (id) => /^[a-zA-Z][\\w-]{1,40}$/.test(id) && !/\\d{4,}|^(radix|headlessui|react|mui|ember|:r)/i.test(id)
  const sel = (el) => {
    const tag = el.tagName.toLowerCase()
    if (el.id && okId(el.id) && document.querySelectorAll('#' + CSS.escape(el.id)).length === 1) return '#' + CSS.escape(el.id)
    for (const a of ['data-testid', 'data-test', 'data-cy', 'data-tour', 'data-id']) { const v = el.getAttribute(a); if (v) return '[' + a + '="' + esc(v) + '"]' }
    const al = el.getAttribute('aria-label'); if (al) return tag + '[aria-label="' + esc(al) + '"]'
    const n = el.getAttribute('name'); if (n && /^(input|select|textarea|button)$/.test(tag)) return tag + '[name="' + esc(n) + '"]'
    const h = el.getAttribute('href'); if (tag === 'a' && h && h.length < 120 && !/^javascript:/i.test(h)) return 'a[href="' + esc(h) + '"]'
    return ''
  }
  // Which bar or area something sits in.
  const where = (el) => {
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      const cs = getComputedStyle(e), r = e.getBoundingClientRect()
      if (cs.position === 'fixed' || cs.position === 'sticky') { if (r.top > innerHeight * 0.6) return 'bottom menu'; if (r.height > innerHeight * 0.6) return 'side menu'; if (r.top < 140) return 'top bar' }
      if (e.getAttribute('role') === 'tablist') return 'tabs'
      if (e.tagName === 'NAV' || e.getAttribute('role') === 'navigation') return 'menu'
      if (e.tagName === 'ASIDE') return 'side menu'
      if (e.tagName === 'HEADER') return 'header'
      if (e.tagName === 'FOOTER') return 'footer'
      if (e.getAttribute('role') === 'dialog') return 'pop-up'
    }
    return 'page'
  }
  const seen = new Set(), out = []
  for (const el of document.querySelectorAll('a[href], button, [role=button], [role=tab], [role=link], [role=menuitem], input:not([type=hidden]), select, textarea, summary, h1, h2, h3')) {
    if (out.length >= 160) break
    if (!vis(el) || el.closest('#__abh_bar,#__tai_bar,[data-tutorial-ai],[data-support-ai]')) continue
    const text = label(el); if (!text && !sel(el)) continue
    const tag = el.tagName.toLowerCase()
    const k = tag + '|' + text + '|' + where(el); if (seen.has(k)) continue; seen.add(k)
    out.push({ tag: /^h[1-3]$/.test(tag) ? 'heading' : el.getAttribute('role') || (tag === 'a' ? 'link' : tag), text, selector: sel(el), where: where(el) })
  }
  // Menu and tab buttons worth pressing: in bars, menus and tab rows, never inside forms.
  const menus = []
  for (const el of document.querySelectorAll('button, [role=tab], [role=button], [role=menuitem], a:not([href]), a[href="#"], a[href^="javascript"]')) {
    if (menus.length >= 24 || !vis(el) || el.closest('form,#__abh_bar,[data-tutorial-ai],[data-support-ai]')) continue
    const w = where(el)
    if (!/menu|bar|tabs|header/.test(w) && el.getAttribute('role') !== 'tab') continue
    const t = label(el)
    if (!t || t.length > 40 || menus.includes(t)) continue
    menus.push(t)
  }
  const links = [...document.querySelectorAll('a[href]')].map((a) => { try { return new URL(a.getAttribute('href'), location.href).href } catch { return '' } }).filter(Boolean)
  const main = document.querySelector('main') || document.body
  return {
    url: location.href,
    path: location.hash.startsWith('#/') ? location.hash.slice(1).split('?')[0] : location.pathname,
    title: clean((document.querySelector('h1') || {}).innerText) || document.title,
    text: clean(main ? main.innerText : '').slice(0, 9000),
    elements: out, links, menus,
    scripts: [...document.scripts].map((s) => s.src).filter(Boolean),
  }
})()`

// Presses one menu/tab button by its words.
const PRESS = (text) => `(() => {
  const want = ${JSON.stringify(text)}
  const clean = (s) => String(s || '').replace(/\\s+/g, ' ').trim()
  const vis = (el) => { const r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1 }
  const b = [...document.querySelectorAll('button, [role=tab], [role=button], [role=menuitem], a')].filter(vis).find((e) => !e.closest('form') && clean(e.getAttribute('aria-label') || e.innerText || e.getAttribute('title')).slice(0, 80) === want)
  if (!b) return false
  b.click(); return true
})()`

// Page addresses written in the site's own code (React, Vue, Next and so on).
const ROUTES = (scripts) => `(async () => {
  const out = new Set()
  const add = (p) => { if (p && p.length < 80 && /^\\/[a-z]/i.test(p) && !/[:*?{}]|\\.(js|css|png|jpe?g|svg|webp|ico|json|woff2?|mp4|pdf)$/i.test(p)) out.add(p.replace(/\\/$/, '')) }
  const scan = (src) => { for (const m of src.matchAll(/\\b(?:path|to|href|navigate|push|replace|redirect)\\s*[:=(]\\s*\\(?\\s*["'\`](\\/[\\w\\-\\/.]*)["'\`]/g)) add(m[1]) }
  const urls = ${JSON.stringify(scripts)}.filter((u) => { try { return new URL(u).origin === location.origin } catch { return false } }).slice(0, 40)
  let seen = 0
  for (const u of urls) {
    try { const t = await (await fetch(u)).text(); scan(t); seen++
      // Code split apps load pages from other files: read those too.
      for (const m of t.matchAll(/["'\`](\\/?assets\\/[\\w\\-.]+\\.js)["'\`]/g)) { if (urls.length < 120) { const x = new URL(m[1], u).href; if (!urls.includes(x)) urls.push(x) } }
    } catch {}
  }
  for (const s of document.querySelectorAll('script:not([src])')) scan(s.textContent || '')
  return [...out]
})()`

/**
 * Reads what one type of user sees. `start` is where they landed after signing in.
 * Returns { pages, setup } where setup is set when the site sent this account to a setup page.
 */
async function explore({ session, start, origin, publicPages = [], max = 45, minutes = 5 }, progress) {
  const win = new BrowserWindow({ show: false, width: 430, height: 900, webPreferences: { session, sandbox: true, contextIsolation: true } })
  win.webContents.setAudioMuted(true)
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  // Phone-sized window: many apps show their bottom menu only on small screens.
  const deadline = Date.now() + minutes * 60000
  const pages = []
  const seen = new Set() // page keys we've read
  const views = new Set() // path + menu words already recorded
  const pubText = new Map(publicPages.map((p) => [p.path.replace(/\/$/, '') || '/', p.text || '']))
  const pub = new Set(pubText.keys())
  const keyOf = (u) => { try { const x = new URL(u); return (x.hash.startsWith('#/') ? x.hash.slice(1).split('?')[0] : x.pathname).replace(/\/$/, '') || '/' } catch { return u } }
  const same = (u) => { try { return new URL(u).origin === origin } catch { return false } }
  let setup = ''
  const record = (p, view) => {
    const path = p.path.replace(/\/$/, '') || '/'
    pages.push({ path, url: p.url, title: !view ? p.title || path : p.title && p.title !== view && !view.startsWith(p.title) ? `${p.title} · ${view}` : view, view: view || undefined, text: p.text, elements: p.elements })
    progress && progress({ pages: pages.length, title: view || p.title || path })
  }
  try {
    const queue = [start]
    // 1. Addresses from the site's code.
    await go(win, start)
    const first = await run(win.webContents, READ).catch(() => null)
    if (first) {
      const routes = await run(win.webContents, ROUTES(first.scripts), 25000).catch(() => [])
      for (const r of routes) if (!RISKY_PATH.test(r) && !LOGIN_PATH.test(r) && !pub.has(r)) queue.push(origin + r)
    }
    // 2. Visit pages, press their menus and tabs, follow links.
    while (queue.length && pages.length < max && Date.now() < deadline) {
      const url = queue.shift()
      if (seen.has(keyOf(url))) continue
      seen.add(keyOf(url))
      await go(win, url)
      const now = win.webContents.getURL()
      const p = await run(win.webContents, READ).catch(() => null)
      if (!p || !same(now)) continue
      const k = keyOf(now)
      if (LOGIN_PATH.test(k)) continue // not allowed for this user (sent to sign in)
      if (SETUP_PATH.test(k)) { if (!setup && keyOf(url) === keyOf(start)) setup = k; continue }
      if (k !== keyOf(url) && seen.has(k) && pages.some((x) => x.path === k)) continue // sent somewhere we've read
      seen.add(k)
      if (pub.has(k) && similar(p.text, pubText.get(k))) continue // the same public page everyone sees
      record(p)
      views.add(k + '|')
      for (const l of p.links) { if (same(l) && !RISKY_PATH.test(l) && !LOGIN_PATH.test(keyOf(l)) && !seen.has(keyOf(l)) && !/\.(pdf|png|jpe?g|gif|svg|zip|mp4|webp)$/i.test(l)) queue.push(l.split('#')[0] + (new URL(l).hash.startsWith('#/') ? new URL(l).hash : '')) }
      // Menu and tab buttons (e.g. a bottom menu of buttons).
      const base = p.text
      for (const m of p.menus) {
        if (RISKY.test(m) || pages.length >= max || Date.now() > deadline) continue
        if (views.has(k + '|' + m)) continue
        views.add(k + '|' + m)
        if (keyOf(win.webContents.getURL()) !== k) await go(win, now)
        const ok = await run(win.webContents, PRESS(m)).catch(() => false)
        if (!ok) continue
        await settleDom(win.webContents, 3000)
        const after = win.webContents.getURL()
        if (!same(after)) { await go(win, now); continue }
        if (keyOf(after) !== k) { if (!seen.has(keyOf(after)) && !LOGIN_PATH.test(keyOf(after))) queue.unshift(after); continue }
        // Same address, different screen: a tab. Record it, then its own tabs (one level down).
        const v = await run(win.webContents, READ).catch(() => null)
        if (!v || v.text === base || similar(v.text, base)) continue
        record(v, m)
        for (const sub of v.menus) {
          if (p.menus.includes(sub) || RISKY.test(sub) || views.has(k + '|' + m + '>' + sub) || pages.length >= max || Date.now() > deadline) continue
          views.add(k + '|' + m + '>' + sub)
          const okSub = await run(win.webContents, PRESS(sub)).catch(() => false)
          if (!okSub) continue
          await settleDom(win.webContents, 2500)
          if (keyOf(win.webContents.getURL()) !== k) { const a2 = win.webContents.getURL(); if (same(a2) && !seen.has(keyOf(a2))) queue.push(a2); await go(win, now); await run(win.webContents, PRESS(m)).catch(() => false); await settleDom(win.webContents, 2500); continue }
          const s2 = await run(win.webContents, READ).catch(() => null)
          if (s2 && !similar(s2.text, v.text)) record(s2, `${m} › ${sub}`)
        }
      }
    }
    return { pages, setup }
  } finally {
    if (!win.isDestroyed()) win.destroy()
  }
}

// Two screens are "the same" when nearly all their word runs match.
function similar(a, b) {
  if (!a || !b) return a === b
  const runs = (t) => { const w = t.slice(0, 3000).toLowerCase().split(/\s+/); const out = new Set(); for (let i = 0; i + 4 <= w.length; i += 2) out.add(w.slice(i, i + 4).join(' ')); return out }
  const A = runs(a), B = runs(b)
  if (!A.size || !B.size) return a.trim() === b.trim()
  let common = 0
  for (const x of A) if (B.has(x)) common++
  return common / Math.max(A.size, B.size) > 0.85
}

module.exports = { explore }
