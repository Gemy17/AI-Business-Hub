// Tutorial AI helpers for the desktop app. No AI here: these open the
// business's website so the owner can sign in as each type of user, read the
// pages they see (buttons, links, menus), preview a tutorial on the real site,
// let the owner point at a button, and read the site's own files.
const { BrowserWindow, dialog, session } = require('electron')
const fs = require('node:fs')
const path = require('node:path')

const WAIT = 1800 // ms to let a page finish drawing after it loads

// A normal Chrome user agent, so sign-in pages (e.g. Google) treat this like a browser.
function chromeUA() {
  const v = process.versions.chrome || '130.0.0.0'
  const os = process.platform === 'win32' ? 'Windows NT 10.0; Win64; x64' : process.platform === 'darwin' ? 'Macintosh; Intel Mac OS X 10_15_7' : 'X11; Linux x86_64'
  return `Mozilla/5.0 (${os}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${v} Safari/537.36`
}
function ses(key) {
  const s = session.fromPartition('persist:tai-' + String(key || 'public').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40))
  s.setUserAgent(chromeUA())
  s.setPermissionRequestHandler((_wc, perm, cb) => cb(perm === 'clipboard-sanitized-write'))
  return s
}
function normUrl(u) {
  let url = String(u || '').trim()
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url
  const x = new URL(url)
  if (!['http:', 'https:'].includes(x.protocol)) throw new Error('Use a normal website address')
  return x.href
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
function load(win, url, timeout = 20000) {
  return new Promise((resolve) => {
    let done = false
    const finish = () => { if (!done) { done = true; clearTimeout(t); resolve() } }
    const t = setTimeout(finish, timeout)
    win.webContents.once('did-finish-load', finish)
    win.webContents.once('did-fail-load', finish)
    win.loadURL(url).catch(finish)
  })
}
function openWindow(key, opts = {}) {
  const win = new BrowserWindow({
    width: 1200, height: 860, show: opts.show !== false, autoHideMenuBar: true, title: opts.title || 'AI Business Hub',
    webPreferences: { session: ses(key), sandbox: true, contextIsolation: true, nodeIntegration: false },
  })
  win.webContents.setAudioMuted(!!opts.mute)
  // Sign-in pop-ups (e.g. "Continue with Google") open in the same signed-in session.
  win.webContents.setWindowOpenHandler(() => (opts.popups === false ? { action: 'deny' } : { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, webPreferences: { session: ses(key), sandbox: true, contextIsolation: true } } }))
  return win
}
// Pages talk back through console messages that start with a marker.
function onMarker(win, marker, cb) {
  win.webContents.on('console-message', (...args) => {
    const msg = typeof args[0] === 'object' && args[0] && 'message' in args[0] ? args[0].message : args[2]
    if (typeof msg === 'string' && msg.startsWith(marker)) { try { cb(JSON.parse(msg.slice(marker.length))) } catch { cb({}) } }
  })
}

// A bar at the top of the page with a big "Done" button.
const BAR = (text, button) => `(() => {
  if (document.getElementById('__tai_bar')) return
  const b = document.createElement('div'); b.id = '__tai_bar'
  b.style.cssText = 'position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:2147483646;display:flex;gap:12px;align-items:center;background:#111;color:#fff;font:600 14px system-ui,sans-serif;padding:8px 8px 8px 16px;border-radius:999px;box-shadow:0 10px 30px rgba(0,0,0,.35)'
  b.appendChild(document.createTextNode(${JSON.stringify(text)}))
  ${button ? `const k = document.createElement('button'); k.textContent = ${JSON.stringify(button)}
  k.style.cssText = 'font:600 14px system-ui,sans-serif;border:0;border-radius:999px;padding:8px 16px;background:#FF6B1A;color:#fff;cursor:pointer'
  k.onclick = () => console.log('__TAI_DONE__{}')
  b.appendChild(k)` : ''}
  document.documentElement.appendChild(b)
})()`

// Fills in a test login if we can find the boxes. The owner can always type it themselves.
const FILL = (email, password) => `(() => {
  const vis = (e) => e && e.offsetParent !== null
  const set = (el, v) => { const p = Object.getPrototypeOf(el); const d = Object.getOwnPropertyDescriptor(p, 'value'); d && d.set ? d.set.call(el, v) : (el.value = v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })) }
  const pass = [...document.querySelectorAll('input[type=password]')].find(vis)
  const user = [...document.querySelectorAll('input[type=email], input[autocomplete=username], input[name*=user i], input[name*=email i], input[id*=email i], input[type=text]')].find(vis)
  let did = false
  if (user && ${JSON.stringify(!!email)} && !user.value) { set(user, ${JSON.stringify(email || '')}); did = true }
  if (pass && ${JSON.stringify(!!password)} && !pass.value) { set(pass, ${JSON.stringify(password || '')}); did = true }
  if (!did) return false
  const form = (pass || user).closest('form')
  const btn = (form || document).querySelector('button[type=submit], input[type=submit]') || [...(form || document).querySelectorAll('button')].find((b) => /log ?in|sign ?in|continue|next|submit/i.test(b.innerText))
  setTimeout(() => { if (btn) btn.click(); else if (form) form.requestSubmit() }, 300)
  return true
})()`

/** Opens the site so the owner can sign in as one type of user. Resolves when they click Done or close the window. */
function login({ key, url, email, password, label }) {
  return new Promise((resolve) => {
    const win = openWindow(key, { title: `Sign in as ${label || 'this user'}` })
    let filled = 0
    let lastUrl = ''
    const done = () => { if (!win.isDestroyed()) win.close() }
    onMarker(win, '__TAI_DONE__', done)
    const decorate = async () => {
      if (win.isDestroyed()) return
      lastUrl = win.webContents.getURL()
      try {
        await win.webContents.executeJavaScript(BAR(`Sign in as ${label || 'this user'}, then click`, 'Done, I’m signed in'))
        if ((email || password) && filled < 2) { if (await win.webContents.executeJavaScript(FILL(email, password))) filled++ }
      } catch {}
    }
    win.webContents.on('did-finish-load', () => setTimeout(decorate, 900))
    win.webContents.on('did-navigate-in-page', () => setTimeout(decorate, 600))
    win.on('closed', () => resolve({ ok: true, url: lastUrl }))
    win.loadURL(normUrl(url)).catch(() => {})
  })
}

/** Signs the hidden scanner out of one user type (forgets that login). */
async function forget(key) { await ses(key).clearStorageData().catch(() => {}) }

// Runs inside a page: what someone can see and press there.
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
  const where = (el) => {
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      const cs = getComputedStyle(e)
      const r = e.getBoundingClientRect()
      if (cs.position === 'fixed' || cs.position === 'sticky') { if (r.top > innerHeight * 0.6) return 'bottom menu'; if (r.top < 120 && r.width > innerWidth * 0.5) return 'top bar'; if (r.height > innerHeight * 0.6) return 'side menu' }
      if (e.tagName === 'NAV' || e.getAttribute('role') === 'navigation') return 'menu'
      if (e.tagName === 'HEADER') return 'header'
      if (e.tagName === 'FOOTER') return 'footer'
      if (e.getAttribute('role') === 'dialog') return 'pop-up'
    }
    return 'page'
  }
  const seen = new Set(), out = []
  const els = document.querySelectorAll('a[href], button, [role=button], [role=tab], [role=link], [role=menuitem], input:not([type=hidden]), select, textarea, summary, h1, h2, h3')
  for (const el of els) {
    if (out.length >= 120) break
    if (!vis(el) || el.closest('#__tai_bar,[data-tutorial-ai]')) continue
    const text = label(el); if (!text && !sel(el)) continue
    const tag = el.tagName.toLowerCase()
    const k = tag + '|' + text + '|' + where(el); if (seen.has(k)) continue; seen.add(k)
    out.push({ tag: /^h[1-3]$/.test(tag) ? 'heading' : el.getAttribute('role') || (tag === 'a' ? 'link' : tag), text, selector: sel(el), where: where(el) })
  }
  const links = [...document.querySelectorAll('a[href]')].map((a) => { try { return new URL(a.getAttribute('href'), location.href).href } catch { return '' } }).filter(Boolean)
  const navButtons = [...document.querySelectorAll('nav button, [role=navigation] button, [role=tab], header button')].filter(vis).map(label).filter(Boolean).slice(0, 14)
  return { url: location.href, path: (location.hash.startsWith('#/') ? location.hash.slice(1) : location.pathname), title: document.title, text: clean(document.body ? document.body.innerText : '').slice(0, 3000), elements: out, links, navButtons }
})()`

// Clicks one menu button (by its words) and reports where it went. Only menu items, never forms or pay buttons.
const CLICK_NAV = (text) => `(() => {
  const want = ${JSON.stringify(text)}
  const clean = (s) => String(s || '').replace(/\\s+/g, ' ').trim()
  const b = [...document.querySelectorAll('nav button, [role=navigation] button, [role=tab], header button')].find((e) => clean(e.getAttribute('aria-label') || e.innerText) === want)
  if (!b) return false
  b.click(); return true
})()`
const RISKY = /log ?out|sign ?out|delete|remove|cancel|pay|buy|checkout|submit|send|apply|post a|confirm|report|block|leave|close account|switch/i

/** Reads the pages one type of user sees (in that user's signed-in session). */
async function scan({ key, urls, max = 18 }, progress) {
  const list = (Array.isArray(urls) ? urls : [urls]).filter(Boolean).map(normUrl)
  if (!list.length) throw new Error('No website address')
  const origin = new URL(list[0]).origin
  const win = openWindow(key, { show: false, mute: true, popups: false })
  const pages = []
  const seen = new Set()
  const queue = [...list]
  const keyOf = (u) => { try { const x = new URL(u); return x.origin + (x.hash.startsWith('#/') ? x.hash.slice(1) : x.pathname).replace(/\/$/, '') } catch { return u } }
  const deadline = Date.now() + 120000
  try {
    let explored = 0
    while (queue.length && pages.length < max && Date.now() < deadline) {
      const u = queue.shift()
      if (seen.has(keyOf(u))) continue
      seen.add(keyOf(u))
      await load(win, u)
      await sleep(WAIT)
      let p
      try { p = await win.webContents.executeJavaScript(READ) } catch { continue }
      // A page that sent us somewhere else (e.g. to sign in) counts once, under where we ended up.
      if (keyOf(p.url) !== keyOf(u) && seen.has(keyOf(p.url))) continue
      seen.add(keyOf(p.url))
      if (!p.url.startsWith(origin)) continue
      pages.push({ path: p.path || '/', url: p.url, title: p.title, text: p.text, elements: p.elements })
      progress && progress({ pages: pages.length, title: p.title || p.path })
      for (const l of p.links) { try { const x = new URL(l); if (x.origin === origin && !/\.(pdf|png|jpe?g|gif|svg|zip|mp4|webp)$/i.test(x.pathname) && !seen.has(keyOf(l))) queue.push(x.origin + x.pathname + (x.hash.startsWith('#/') ? x.hash : '')) } catch {} }
      // Apps that change pages with buttons (no links): try their menu buttons on the first pages.
      if (explored < 3 && p.navButtons.length) {
        explored++
        for (const label of p.navButtons) {
          if (RISKY.test(label) || Date.now() > deadline) continue
          try {
            if (keyOf(win.webContents.getURL()) !== keyOf(p.url)) { await load(win, p.url); await sleep(WAIT) }
            if (!(await win.webContents.executeJavaScript(CLICK_NAV(label)))) continue
            await sleep(900)
            const now = win.webContents.getURL()
            if (keyOf(now) !== keyOf(p.url) && now.startsWith(origin) && !seen.has(keyOf(now))) queue.unshift(now)
          } catch {}
        }
      }
    }
    return { pages }
  } finally {
    if (!win.isDestroyed()) win.destroy()
  }
}

/** Shows a tutorial on the real website (signed in as that user type), without publishing it. */
let previewWin = null
function preview({ key, url, code, tutorial, style, step }) {
  if (previewWin && !previewWin.isDestroyed()) previewWin.close()
  const win = openWindow(key, { title: `Preview: ${tutorial && tutorial.name || 'tutorial'}` })
  previewWin = win
  let fresh = true
  const inject = async () => {
    if (win.isDestroyed()) return
    const cfg = JSON.stringify({ tutorial, style, step: step || 0, fresh })
    fresh = false
    try { await win.webContents.executeJavaScript(`window.__TUTORIAL_AI_PREVIEW = ${cfg}; window.__TAI_PREVIEW_ON = 0;\n${code}\n;0`) } catch {}
  }
  win.webContents.on('did-finish-load', () => setTimeout(inject, WAIT))
  win.loadURL(normUrl(url)).catch(() => {})
  return { ok: true }
}

/** Lets the owner click the button a step should point at. Resolves with how to find it again. */
function pick({ key, url }) {
  return new Promise((resolve) => {
    const win = openWindow(key, { title: 'Click the thing this step should point at' })
    let result = null
    onMarker(win, '__TAI_PICK__', (r) => { result = r; if (!win.isDestroyed()) win.close() })
    const PICKER = `(() => {
      if (window.__taiPicker) return; window.__taiPicker = 1
      const box = document.createElement('div'); box.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483645;border:3px solid #FF6B1A;border-radius:10px;box-shadow:0 0 0 4000px rgba(0,0,0,.25);transition:all .08s'
      document.documentElement.appendChild(box)
      const clean = (s) => String(s || '').replace(/\\s+/g, ' ').trim()
      const pickable = (e) => e.closest('a,button,[role=button],[role=tab],[role=link],[role=menuitem],input,select,textarea,label,summary,li,h1,h2,h3,img') || e
      let cur = null
      addEventListener('mousemove', (ev) => { const e = document.elementFromPoint(ev.clientX, ev.clientY); if (!e || e.closest('#__tai_bar')) return; cur = pickable(e); const r = cur.getBoundingClientRect(); Object.assign(box.style, { left: r.left - 4 + 'px', top: r.top - 4 + 'px', width: r.width + 8 + 'px', height: r.height + 8 + 'px' }) }, true)
      addEventListener('click', (ev) => {
        if (ev.target.closest && ev.target.closest('#__tai_bar')) return
        if (!ev.altKey) { ev.preventDefault(); ev.stopPropagation() } else return
        const e = cur || pickable(ev.target)
        const al = e.getAttribute('aria-label')
        let selector = ''
        if (e.id && /^[a-zA-Z][\\w-]{1,40}$/.test(e.id) && !/\\d{4,}/.test(e.id)) selector = '#' + CSS.escape(e.id)
        else for (const a of ['data-testid', 'data-test', 'data-cy', 'data-tour']) { const v = e.getAttribute(a); if (v) { selector = '[' + a + '="' + v.replace(/"/g, '\\\\"') + '"]'; break } }
        if (!selector && al) selector = e.tagName.toLowerCase() + '[aria-label="' + al.replace(/"/g, '\\\\"') + '"]'
        const text = clean(al || e.innerText || e.getAttribute('placeholder') || e.getAttribute('alt') || '').slice(0, 80)
        console.log('__TAI_PICK__' + JSON.stringify({ selector, text, tag: e.tagName.toLowerCase(), path: location.hash.startsWith('#/') ? location.hash.slice(1) : location.pathname }))
      }, true)
    })()`
    const ready = async () => {
      if (win.isDestroyed()) return
      try {
        await win.webContents.executeJavaScript(BAR('Click the button or spot this step should point at. Hold Alt and click to use the page normally.', null))
        await win.webContents.executeJavaScript(PICKER)
      } catch {}
    }
    win.webContents.on('did-finish-load', () => setTimeout(ready, 900))
    win.webContents.on('did-navigate-in-page', () => setTimeout(ready, 600))
    win.on('closed', () => resolve(result))
    win.loadURL(normUrl(url)).catch(() => {})
  })
}

// ---------- the site's own files ----------
const SKIP_DIRS = /^(node_modules|\.git|dist|build|out|coverage|\.next|\.nuxt|\.cache|vendor|server|api|supabase|migrations|tests?|__tests__|scripts|admin|internal|mockups?|stories|storybook)$/i
const UI_FILES = /\.(tsx|jsx|vue|svelte|astro|html?)$/i
const MAYBE = /\.(ts|js|mjs)$/i

function strings(src) {
  const out = new Set()
  const add = (s) => { s = String(s).replace(/\s+/g, ' ').trim(); if (/^[a-z0-9:\/\[\]._%!\- ]+$/.test(s) && /-|:/.test(s)) return; if (s.length >= 2 && s.length <= 80 && /[a-zA-Z]{2}/.test(s) && !/^[\w.-]+\.(png|svg|jpg|css|js)$|^(https?:|\/\/|#[0-9a-f]{3,6}$)|[{}<>;=]|^[a-z]+([A-Z][a-z]+)+$|^[\w-]+$/.test(s) || /^[A-Z][a-z]+$/.test(s)) out.add(s) }
  for (const m of src.matchAll(/>([^<>{}`]{2,80})</g)) add(m[1])
  for (const m of src.matchAll(/\b(?:aria-label|placeholder|title|label|alt|name|text|description)\s*[:=]\s*\{?\s*["'`]([^"'`]{2,80})["'`]/g)) add(m[1])
  return [...out]
}
function routes(src) {
  const out = new Set()
  for (const m of src.matchAll(/\b(?:path|to|href|navigate\()\s*[:=(]?\s*\{?\s*["'`](\/[\w\-/:.*]*)["'`]/g)) if (m[1].length < 80) out.add(m[1])
  return [...out]
}

/** Lets the owner choose their site's folder, then reads its routes and the words on screen. */
async function readFolder(parent) {
  const r = await dialog.showOpenDialog(parent, { title: 'Choose your website’s folder', properties: ['openDirectory'] })
  if (r.canceled || !r.filePaths[0]) return { canceled: true }
  const base = r.filePaths[0]
  const files = []
  const walk = (dir, depth) => {
    if (depth > 8 || files.length > 600) return
    let entries = []
    try { entries = fs.readdirSync(dir, { withFileTypes: true }) } catch { return }
    for (const e of entries) {
      const p = path.join(dir, e.name)
      if (e.isDirectory()) { if (!SKIP_DIRS.test(e.name) && !e.name.startsWith('.')) walk(p, depth + 1) }
      else if (/^(admin|internal)/i.test(e.name) || /\.(test|spec|stories)\./i.test(e.name)) continue
      else if (UI_FILES.test(e.name) || (MAYBE.test(e.name) && /(route|nav|menu|page|app|config)/i.test(e.name))) files.push(p)
    }
  }
  walk(base, 0)
  // Pages, menus and layouts first: they matter most for a tour.
  const rank = (f) => (/(^|[\\/])(pages?|routes?|screens?|views?)[\\/]/i.test(f) ? 0 : /(nav|menu|layout|header|sidebar|app)\./i.test(f) ? 1 : 2)
  files.sort((a, b) => rank(a) - rank(b))
  const allRoutes = new Set()
  const parts = []
  let read = 0
  for (const f of files) {
    let src = ''
    try { const st = fs.statSync(f); if (st.size > 400_000) continue; src = fs.readFileSync(f, 'utf8') } catch { continue }
    read++
    routes(src).forEach((x) => { if (!/^\/(admin|api|internal)\b/i.test(x)) allRoutes.add(x) })
    const s = strings(src)
    if (s.length) parts.push(`${path.relative(base, f).replace(/\\/g, '/')}: ${s.join(' | ')}`)
  }
  let summary = `Pages (routes): ${[...allRoutes].sort().join(', ')}\n\nWords on screen, by file:\n`
  for (const p of parts) { if (summary.length + p.length > 70_000) break; summary += p.slice(0, 1500) + '\n' }
  return { canceled: false, folder: path.basename(base), files: read, routes: [...allRoutes].sort(), summary }
}

module.exports = { login, forget, scan, preview, pick, readFolder }
