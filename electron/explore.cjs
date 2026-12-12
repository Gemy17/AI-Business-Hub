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
const SETUP_PATH = /(complete-setup|onboarding|accept-terms|\/pin\b|verify|otp|2fa|mfa|finish-?setup|getting-started)/i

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
  await settleDom(win.webContents, 14000)
  await clearTips(win.webContents)
}
// Moves to another page inside a web app without reloading it, the way the
// app's own menu would (keeps the app's memory, and is much faster). Falls
// back to a normal load when the site doesn't react to it.
async function goApp(win, url, origin) {
  const wc = win.webContents
  let cur = ''
  try { cur = wc.getURL() } catch {}
  let target
  try { target = new URL(url) } catch { return go(win, url) }
  if (!cur || wc.isLoading() || new URL(cur).origin !== origin || target.origin !== origin || target.hash.startsWith('#/')) return go(win, url)
  const before = await run(wc, 'document.body ? document.body.innerText.slice(0, 3000) : ""', 3000).catch(() => null)
  if (before == null) return go(win, url)
  const path = target.pathname + target.search
  const ok = await run(wc, `(() => {
    const st = history.state && typeof history.state === 'object' ? history.state : {}
    history.pushState({ usr: null, key: Math.random().toString(36).slice(2, 10), idx: (typeof st.idx === 'number' ? st.idx : 0) + 1 }, '', ${JSON.stringify(path)})
    dispatchEvent(new PopStateEvent('popstate', { state: history.state }))
    return true
  })()`, 3000).catch(() => false)
  if (!ok) return go(win, url)
  await settleDom(wc, 8000)
  const after = await run(wc, 'document.body ? document.body.innerText.slice(0, 3000) : ""', 3000).catch(() => null)
  // Nothing redrew: a normal website (or an app that ignores it). Load it properly.
  if (after == null || after === before) return go(win, url)
  await clearTips(wc)
}
// Waits until the page stops changing and has real words on it (apps show a
// loading screen first, then draw the page once they know who's signed in).
async function settleDom(wc, max = 6000) {
  let last = -1, same = 0
  const end = Date.now() + max
  await sleep(120)
  while (Date.now() < end) {
    const r = await run(wc, '(() => { const b = document.body; if (!b) return [0, 0]; const t = b.innerText.replace(/\\s+/g, " ").trim(); return [t.length, document.querySelectorAll("*").length, !!document.querySelector("[aria-busy=true], [class*=skeleton i], [class*=spinner i], [class*=animate-spin]") && t.length < 400] })()', 3000).catch(() => [-1, 0, false])
    const n = r[0] + r[1]
    const loading = r[0] < 25 || r[2]
    if (n === last && n > 0 && !loading) { if (++same >= 2) break } else same = 0
    last = n
    await sleep(150)
  }
}
// Help pop-ups that walk new users through the app ("Skip all tips", "Skip
// tour"). They cover the page, so close them once before reading.
// Money words are never pressed, even on what looks like a tab: on a real signed-in account they could start a real payment.
const MONEY = /\b(withdraw|donate|donation|invest|transfer|top ?up|cash ?out|payout|pay|send money|deposit|tip)\b/i
// A tab called just "Tips" (e.g. Jobs: Schedule, Find, Tips) only shows tips, so it's read; "Skip all tips" never is.
const skipMenu = (m, tabs = []) => {
  const t = String(m).trim()
  if ((tabs || []).includes(m) && /^tips$/i.test(t)) return false
  return RISKY.test(t) || TIPS.test(t) || MONEY.test(t)
}
const TIPS = /^[^\w]*(skip|skip all|skip all tips|skip tips|skip tour|skip tutorial|got it|next|back|previous|prev|dismiss|done|ok|okay|later|not now|maybe later|continue|close tips|end tour)[^\w]*$|\b(tips?|tour|coach ?marks?|walkthrough)\b/i
const CLEAR_TIPS = `(() => {
  const clean = (s) => String(s || '').replace(/\\s+/g, ' ').trim()
  const b = [...document.querySelectorAll('button, [role=button], a')].find((e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && /^(skip all tips|skip tips|skip tour|skip tutorial|skip all|dismiss tips|end tour|close tips)$/i.test(clean(e.getAttribute('aria-label') || e.innerText || e.getAttribute('title'))) })
  if (!b) return false
  b.click(); return true
})()`
async function clearTips(wc) {
  for (let i = 0; i < 2; i++) {
    const hit = await run(wc, CLEAR_TIPS, 3000).catch(() => false)
    if (!hit) return
    await settleDom(wc, 2500)
  }
}

// Runs inside the page: what someone can see and press, plus the menu buttons to try.
const READ = `(() => {
  const TIPS_RE = ${TIPS}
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
  // A row of 4 to 8 short buttons side by side (e.g. Schedule, Find, Tips, Messages, History): a tab bar,
  // even when the site doesn't mark it as one.
  const tabRow = (el) => {
    const p = el.parentElement
    if (!p || el.closest('[role=dialog]')) return false
    const kids = [...p.children].filter(vis)
    const btns = kids.filter((c) => c.tagName === 'BUTTON' || c.getAttribute('role') === 'tab' || (c.tagName === 'A' && !c.getAttribute('href')))
    if (btns.length < (btns.some((b) => b.getAttribute('role') === 'tab') ? 2 : 4) || btns.length > 8 || btns.length < kids.length) return false
    const tops = new Set(btns.map((b) => Math.round(b.getBoundingClientRect().top / 6)))
    if (tops.size > 1) return false
    if (!btns.every((b) => { const t = label(b); return t && t.length <= 20 && t.split(' ').length <= 3 })) return false
    // Real tabs show which one is open: marked as selected, or one button styled differently from the rest.
    // A row of plain action buttons (Save, Withdraw, Donate, Send) has neither.
    const marked = btns.some((b) => b.getAttribute('aria-selected') === 'true' || b.getAttribute('aria-pressed') === 'true' || b.hasAttribute('aria-current') || b.getAttribute('data-state') === 'active')
    const looks = btns.map((b) => b.className + '|' + getComputedStyle(b).backgroundColor + '|' + getComputedStyle(b).color)
    const odd = looks.filter((l) => looks.filter((x) => x === l).length === 1).length
    return marked || (odd === 1 && new Set(looks).size === 2) ? 'tabs' : 'row'
  }
  // Menu and tab buttons worth pressing: in bars, menus and tab rows, never inside forms.
  const menus = [], tabs = []
  for (const el of document.querySelectorAll('button, [role=tab], [role=button], [role=menuitem], a:not([href]), a[href="#"], a[href^="javascript"]')) {
    if (menus.length >= 32 || !vis(el) || el.closest('form,#__abh_bar,[data-tutorial-ai],[data-support-ai]')) continue
    const w = where(el)
    if (!/menu|bar|tabs|header/.test(w) && el.getAttribute('role') !== 'tab' && !tabRow(el)) continue
    const t = label(el)
    const row = tabRow(el)
    if (row === 'tabs' && !tabs.includes(t)) tabs.push(t)
    if (!t || t.length > 40 || menus.includes(t) || (TIPS_RE.test(t) && !(row === 'tabs' && /^tips?$/i.test(t))) || el.closest('[class*=coachmark i],[class*=tooltip i],[data-coachmark],[role=tooltip]')) continue
    menus.push(t)
  }
  const links = [...document.querySelectorAll('a[href]')].map((a) => { try { return new URL(a.getAttribute('href'), location.href).href } catch { return '' } }).filter(Boolean)
  const main = document.querySelector('main') || document.body
  return {
    url: location.href,
    path: location.hash.startsWith('#/') ? location.hash.slice(1).split('?')[0] : location.pathname,
    title: clean((document.querySelector('h1') || {}).innerText) || document.title,
    text: clean(main ? main.innerText : '').slice(0, 9000),
    elements: out, links, menus, tabs,
    scripts: [...[...document.scripts].map((s) => s.src), ...[...document.querySelectorAll('link[rel=modulepreload], link[rel=preload][as=script]')].map((l) => l.href)].filter(Boolean),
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
// The files are fetched by the app itself (not the page), so files kept on
// another server (a CDN) work too. Returns every address, including ones with
// a changing part like /jobs/:jobId (those are listed, not visited).
const ROUTE_RE = /\b(?:path|to|href|navigate|push|replace|redirect|pathname)\s*[:=(]\s*\(?\s*["'`](\/[\w\-\/.:*]*)["'`]/g
const CHUNK_RE = /["'`]((?:\.{1,2}\/|\/)?(?:[\w\-]+\/)*[\w\-.]+\.m?js)["'`]/g
// Every user type of a site loads the same code, so its page addresses are found once and kept for a while.
const routeCache = new Map()
async function findRoutes(session, scripts, html, deadline) {
  const ck = [...new Set(scripts)].sort().join('|')
  const hit = routeCache.get(ck)
  if (hit && Date.now() - hit.at < 15 * 60000) return hit.routes
  const routes = await findRoutesNow(session, scripts, html, deadline)
  if (routes.length) routeCache.set(ck, { at: Date.now(), routes })
  return routes
}
async function findRoutesNow(session, scripts, html, deadline) {
  const out = new Set()
  const add = (p) => {
    p = p.replace(/\/+$/, '')
    if (!p || p.length > 90 || !/^\/[a-z]/i.test(p) || /\*|[?{}]|\/\/|\.(m?js|css|png|jpe?g|svg|webp|ico|json|woff2?|mp4|pdf|html?)$/i.test(p)) return
    out.add(p)
  }
  const scan = (src) => { for (const m of src.matchAll(ROUTE_RE)) add(m[1]) }
  scan(html || '')
  const urls = [...new Set(scripts)].filter((u) => /^https?:/i.test(u)).slice(0, 40)
  const hosts = new Set(urls.map((u) => { try { return new URL(u).host } catch { return '' } }))
  const get = async (u) => {
    if (session.fetch) { const r = await session.fetch(u); return r.ok ? r.text() : '' }
    const r = await fetch(u); return r.ok ? r.text() : ''
  }
  // Eight files at a time.
  let i = 0
  const one = async (u) => {
    try {
      const t = await Promise.race([get(u), sleep(10000).then(() => '')])
      scan(t)
      // Code-split apps load each page from its own file: read those too.
      for (const m of t.matchAll(CHUNK_RE)) {
        let x; try { x = new URL(m[1], u) } catch { continue }
        if (hosts.has(x.host) && !urls.includes(x.href) && urls.length < 160) urls.push(x.href)
      }
    } catch {}
  }
  while (i < urls.length && i < 160 && Date.now() < deadline) {
    const batch = urls.slice(i, Math.min(i + 8, 160))
    i += batch.length
    await Promise.all(batch.map(one))
  }
  return [...out].sort()
}

/**
 * Reads what one type of user sees. `start` is where they landed after signing in.
 * Returns { pages, setup, routes }: setup is set when the site sent this account to a
 * setup page; routes are all page addresses found in the site's code (e.g. /jobs/:jobId).
 */
async function explore({ session, start, origin, publicPages = [], max = 160, minutes = 12 }, progress) {
  const win = new BrowserWindow({ show: false, width: 430, height: 900, webPreferences: { session, sandbox: true, contextIsolation: true } })
  win.webContents.setAudioMuted(true)
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  // Phone-sized window: many apps show their bottom menu only on small screens.
  const deadline = Date.now() + minutes * 60000
  const pages = []
  const seen = new Set() // page keys we've read
  const views = new Set() // path + menu words already recorded
  // Menu buttons that open another page (a bottom menu shows the same ones on every page): press each once, not on every page.
  const leadsAway = new Set()
  const pubText = new Map(publicPages.map((p) => [p.path.replace(/\/$/, '') || '/', p.text || '']))
  const pub = new Set(pubText.keys())
  const keyOf = (u) => { try { const x = new URL(u); return (x.hash.startsWith('#/') ? x.hash.slice(1).split('?')[0] : x.pathname).replace(/\/$/, '') || '/' } catch { return u } }
  const same = (u) => { try { return new URL(u).origin === origin } catch { return false } }
  let setup = ''
  let routes = []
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
      const html = await run(win.webContents, '[...document.querySelectorAll("script:not([src])")].map((s) => s.textContent).join("\\n").slice(0, 400000)', 5000).catch(() => '')
      routes = await findRoutes(session, first.scripts, html, Date.now() + 45000).catch(() => [])
      // Visit the fixed addresses (not ones with a changing part like :jobId). When this user's pages share a
      // first part (/junior/...), only visit those: other types' pages just send them back, and cost time.
      const startKey = keyOf(win.webContents.getURL() || start)
      const part = startKey.split('/')[1] || ''
      const mine = part && routes.filter((r) => r.split('/')[1] === part).length >= 3 ? part : ''
      for (const r of routes) if ((!mine || r.split('/')[1] === mine) && !r.includes(':') && !RISKY_PATH.test(r) && !LOGIN_PATH.test(r) && !SETUP_PATH.test(r) && !pub.has(r)) queue.push(origin + r)
    }
    // 2. Visit pages, press their menus and tabs, follow links.
    while (queue.length && pages.length < max && Date.now() < deadline) {
      const url = queue.shift()
      if (seen.has(keyOf(url))) continue
      seen.add(keyOf(url))
      await goApp(win, url, origin)
      const now = win.webContents.getURL()
      let p = await run(win.webContents, READ).catch(() => null)
      // Still loading? Give it one more go with a fresh load.
      if (p && p.text.length < 20 && !p.elements.some((e) => e.tag !== 'heading')) { await go(win, url); p = await run(win.webContents, READ).catch(() => null) }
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
        if (skipMenu(m, p.tabs) || pages.length >= max || Date.now() > deadline) continue
        if (views.has(k + '|' + m)) continue
        views.add(k + '|' + m)
        if (leadsAway.has(m) && !(p.tabs || []).includes(m)) continue
        if (keyOf(win.webContents.getURL()) !== k) await goApp(win, now, origin)
        const ok = await run(win.webContents, PRESS(m)).catch(() => false)
        if (!ok) continue
        await settleDom(win.webContents, 3000)
        const after = win.webContents.getURL()
        if (!same(after)) { await go(win, now); continue }
        if (keyOf(after) !== k && SETUP_PATH.test(keyOf(after))) { await go(win, now); continue }
        if (keyOf(after) !== k) { leadsAway.add(m); if (!seen.has(keyOf(after)) && !LOGIN_PATH.test(keyOf(after))) queue.unshift(after); continue }
        // Same address, different screen: a tab. Record it, then its own tabs (one level down).
        const v = await run(win.webContents, READ).catch(() => null)
        if (!v || v.text === base || similar(v.text, base)) continue
        record(v, m)
        for (const sub of v.menus) {
          if (p.menus.includes(sub) || skipMenu(sub, v.tabs) || views.has(k + '|' + m + '>' + sub) || pages.length >= max || Date.now() > deadline) continue
          views.add(k + '|' + m + '>' + sub)
          const okSub = await run(win.webContents, PRESS(sub)).catch(() => false)
          if (!okSub) continue
          await settleDom(win.webContents, 2500)
          if (keyOf(win.webContents.getURL()) !== k) { const a2 = win.webContents.getURL(); if (same(a2) && !seen.has(keyOf(a2))) queue.push(a2); await goApp(win, now, origin); await run(win.webContents, PRESS(m)).catch(() => false); await settleDom(win.webContents, 2500); continue }
          const s2 = await run(win.webContents, READ).catch(() => null)
          if (s2 && !similar(s2.text, v.text)) record(s2, `${m} › ${sub}`)
        }
      }
    }
    return { pages, setup, routes }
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
