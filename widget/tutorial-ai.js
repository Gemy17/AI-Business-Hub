/*
 * Tutorial AI - guided tours for your website or web app.
 * Made with AI Business Hub. Paste one line before </body>:
 *   <script src="https://cdn.jsdelivr.net/gh/Gemy17/AI-Business-Hub@main/widget/tutorial-ai.js" data-site="tk_..." async></script>
 * Optional: data-user="USER_ID" data-type="Juniors", or call
 *   window.TutorialAI.identify({ id: user.id, type: 'Juniors' }) after someone signs in.
 *   window.TutorialAI.start()  starts the tour again (e.g. from a "Show me around" button).
 * Showing tours never uses AI. Keep this file ASCII only.
 */
(function () {
  'use strict'
  var VERSION = 9
  // The Hub's preview injects this script with window.__TUTORIAL_AI_PREVIEW set. That copy takes over;
  // a copy already on the page steps aside, and a copy that loads later does nothing.
  var PREVIEW = window.__TUTORIAL_AI_PREVIEW && !window.__TAI_PREVIEW_ON ? window.__TUTORIAL_AI_PREVIEW : null
  if (!PREVIEW && window.__TAI_BOOTED && window.__TAI_BOOTED >= VERSION) return
  if (PREVIEW) window.__TAI_PREVIEW_ON = 1
  window.__TAI_BOOTED = VERSION
  var previewElsewhere = function () { return !PREVIEW && !!window.__TAI_PREVIEW_ON }

  var me = document.currentScript || document.querySelector('script[data-site][src*="tutorial-ai"]')
  var attr = function (n) { return (me && me.getAttribute(n)) || '' }
  var API = attr('data-api') || 'https://jclxybujlsmbaevxpdim.supabase.co/functions/v1/tutorial'
  var SITE = attr('data-site')
  var user = { id: attr('data-user'), type: attr('data-type') }

  // ---------- small helpers ----------
  function store(kind) { try { return kind === 's' ? window.sessionStorage : window.localStorage } catch (e) { return null } }
  function readJson(kind, k, d) { try { var v = store(kind) && store(kind).getItem(k); return v ? JSON.parse(v) : d } catch (e) { return d } }
  function writeJson(kind, k, v) { try { store(kind) && store(kind).setItem(k, JSON.stringify(v)) } catch (e) {} }
  function norm(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() }
  function single(s) { s = norm(s); return s.replace(/(ies)$/, 'y').replace(/s$/, '') }
  function post(action, data) {
    var body = { action: action, key: SITE }
    for (var k in data) body[k] = data[k]
    return fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(function (r) { return r.json() })
  }
  function visitor() {
    var v = readJson('l', 'tai:visitor', '')
    if (!v) { v = 'v_' + Math.random().toString(36).slice(2) + Date.now().toString(36); writeJson('l', 'tai:visitor', v) }
    return v
  }
  function who() { return user.id ? 'u_' + user.id : visitor() }
  function currentPath() {
    var h = location.hash || ''
    if (h.indexOf('#/') === 0) return h.slice(1).split('?')[0]
    return location.pathname || '/'
  }
  function pathMatches(pattern, path) {
    if (!pattern) return true
    var p = String(pattern).split('?')[0].split('#')[0]
    try { if (/^https?:/i.test(p)) p = new URL(p).pathname } catch (e) {}
    var trim = function (x) { return x.length > 1 ? x.replace(/\/+$/, '') : x }
    p = trim(p); path = trim(path)
    if (p === path) return true
    var re = '^' + p.split('/').map(function (seg) { return seg.charAt(0) === ':' || seg === '*' ? '[^/]+' : seg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') }).join('/') + '$'
    try { return new RegExp(re, 'i').test(path) } catch (e) { return false }
  }

  // ---------- finding the thing to highlight ----------
  function visible(el) {
    if (!el || !el.getBoundingClientRect) return false
    var r = el.getBoundingClientRect()
    if (r.width < 2 || r.height < 2) return false
    var cs = getComputedStyle(el)
    return cs.visibility !== 'hidden' && cs.display !== 'none' && parseFloat(cs.opacity || '1') > 0.05
  }
  var CLICKABLE = 'a,button,[role="button"],[role="tab"],[role="link"],[role="menuitem"],[role="option"],input,select,textarea,label,summary,[onclick],[tabindex]'
  function labelOf(el) {
    return norm(el.getAttribute('aria-label') || el.innerText || el.textContent || el.getAttribute('placeholder') || el.getAttribute('title') || el.value || '')
  }
  function inView(el) { var r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth }
  function best(list, tag) {
    list.sort(function (a, b) {
      var ta = tag && a.tagName.toLowerCase() === tag ? 0 : 1, tb = tag && b.tagName.toLowerCase() === tag ? 0 : 1
      if (ta !== tb) return ta - tb
      var va = inView(a) ? 0 : 1, vb = inView(b) ? 0 : 1
      if (va !== vb) return va - vb
      var ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect()
      return ra.width * ra.height - rb.width * rb.height
    })
    return list[0] || null
  }
  function findTarget(t) {
    if (!t) return null
    if (t.selector) {
      try {
        var all = document.querySelectorAll(t.selector), vis = []
        for (var i = 0; i < all.length; i++) if (visible(all[i]) && !inUs(all[i])) vis.push(all[i])
        if (vis.length === 1 || (vis.length && !t.text)) return vis[0]
        if (vis.length > 1) { var want0 = norm(t.text); for (var j = 0; j < vis.length; j++) if (labelOf(vis[j]) === want0) return vis[j]; return vis[0] }
      } catch (e) {}
    }
    var want = norm(t.text)
    if (!want) return null
    var cands = document.querySelectorAll(CLICKABLE), exact = [], starts = []
    for (var k = 0; k < cands.length; k++) {
      var el = cands[k]
      if (inUs(el) || !visible(el)) continue
      var l = labelOf(el)
      if (l === want) exact.push(el)
      else if (l && l.length <= want.length * 2 + 12 && (l.indexOf(want + ' ') === 0 || l.indexOf(' ' + want) >= 0 || l.indexOf(want) === 0)) starts.push(el)
    }
    var hit = best(exact, t.tag) || best(starts, t.tag)
    if (hit) return hit
    // Plain text anywhere (headings, cards): the smallest element whose own words match.
    var any = document.querySelectorAll('h1,h2,h3,h4,p,span,div,li,td,img[alt]'), leaf = []
    for (var m = 0; m < any.length && m < 4000; m++) {
      var e2 = any[m]
      if (inUs(e2) || !visible(e2)) continue
      var lab = e2.tagName === 'IMG' ? norm(e2.getAttribute('alt')) : norm(e2.innerText)
      if (lab === want) leaf.push(e2)
    }
    return best(leaf, t.tag)
  }

  // ---------- drawing ----------
  var host, root, ui = {}
  function inUs(el) { return host && (el === host || host.contains(el)) }
  var style = {}
  function css() {
    var accent = style.accent || '#FF6B1A'
    var dark = style.theme === 'dark'
    var card = dark ? '#16161A' : '#FFFFFF', ink = dark ? '#F4F4F5' : '#111114', muted = dark ? '#A1A1AA' : '#5B5B66', line = dark ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.08)'
    var font = style.font ? '"' + String(style.font).replace(/"/g, '') + '", system-ui, sans-serif' : 'inherit'
    return '' +
      ':host{all:initial}' +
      '*{box-sizing:border-box}' +
      '.wrap{position:fixed;inset:0;z-index:2147483000;pointer-events:none;font-family:' + font + ';-webkit-font-smoothing:antialiased}' +
      '.block{position:fixed;pointer-events:auto;background:transparent}' +
      '.shade{position:fixed;inset:0;background:rgba(0,0,0,' + (style.dim || 0.6) + ');transition:opacity .25s}' +
      '.hole{position:fixed;border-radius:14px;box-shadow:0 0 0 200vmax rgba(0,0,0,' + (style.dim || 0.6) + ');transition:all .35s cubic-bezier(.2,.8,.2,1);pointer-events:none}' +
      '.ring{position:absolute;inset:-6px;border-radius:inherit;border:3px solid ' + accent + ';animation:tai-pulse 1.6s ease-out infinite}' +
      '@keyframes tai-pulse{0%{transform:scale(.96);opacity:1}100%{transform:scale(1.18);opacity:0}}' +
      '.tip{position:fixed;display:flex;align-items:flex-end;gap:10px;pointer-events:auto;transition:top .35s cubic-bezier(.2,.8,.2,1),left .35s cubic-bezier(.2,.8,.2,1),opacity .2s;max-width:calc(100vw - 24px)}' +
      '.tip.right{flex-direction:row-reverse}' +
      '.who{flex:none;width:84px;height:84px;display:flex;align-items:flex-end;justify-content:center;animation:tai-bob 2.6s ease-in-out infinite}' +
      '.who img{max-width:84px;max-height:84px;object-fit:contain;filter:drop-shadow(0 6px 14px rgba(0,0,0,.35))}' +
      '@keyframes tai-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}' +
      '.card{position:relative;width:310px;max-width:calc(100vw - 120px);background:' + card + ';color:' + ink + ';border-radius:18px;padding:16px 16px 14px;box-shadow:0 18px 50px rgba(0,0,0,.35);border:1px solid ' + line + '}' +
      '.card:after{content:"";position:absolute;bottom:22px;left:-7px;width:14px;height:14px;background:' + card + ';transform:rotate(45deg);border-left:1px solid ' + line + ';border-bottom:1px solid ' + line + '}' +
      '.tip.right .card:after{left:auto;right:-7px;border:0;border-right:1px solid ' + line + ';border-top:1px solid ' + line + '}' +
      '.tip.nowho .card:after{display:none}' +
      '.name{font-size:12px;font-weight:600;color:' + accent + ';margin:0 0 4px}' +
      '.title{font-size:16px;font-weight:700;margin:0 0 4px;line-height:1.3;padding-right:56px}' +
      '.text{font-size:14px;line-height:1.5;margin:0;color:' + ink + ';opacity:.88;white-space:pre-wrap}' +
      '.foot{display:flex;align-items:center;gap:8px;margin-top:14px}' +
      '.count{font-size:12px;color:' + muted + ';margin-right:auto}' +
      '.btn{font:inherit;font-size:13.5px;font-weight:600;border:0;border-radius:999px;padding:8px 16px;cursor:pointer;background:' + accent + ';color:' + (contrast(accent)) + '}' +
      '.btn.ghost{background:transparent;color:' + muted + ';padding:8px 10px}' +
      '.btn:hover{filter:brightness(1.06)}' +
      '.btn:focus{outline:none}.btn:focus-visible{outline:2px solid ' + accent + ';outline-offset:2px}' +
      '.skip{position:absolute;top:12px;right:12px;font:inherit;font-size:12px;font-weight:600;color:' + muted + ';background:transparent;border:0;cursor:pointer;padding:4px 6px;border-radius:8px}' +
      '.skip:hover{color:' + ink + '}' +
      '.hint{font-size:12.5px;color:' + accent + ';font-weight:600;margin-top:8px}' +
      '.pill{position:fixed;bottom:18px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:10px;pointer-events:auto;background:' + card + ';color:' + ink + ';border-radius:999px;padding:8px 8px 8px 16px;box-shadow:0 10px 30px rgba(0,0,0,.25);border:1px solid ' + line + ';font-size:13.5px}' +
      '.dot{width:8px;height:8px;border-radius:50%;background:' + accent + '}' +
      '.fade{animation:tai-in .3s ease-out}' +
      '@keyframes tai-in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}' +
      '@media (prefers-reduced-motion:reduce){.ring,.who{animation:none}.hole,.tip{transition:none}}'
  }
  function contrast(hex) {
    var m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex || '')
    if (!m) return '#fff'
    var l = [m[1], m[2], m[3]].map(function (h) { var c = parseInt(h, 16) / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4) })
    var L = 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]
    return L > 0.4 ? '#111114' : '#ffffff'
  }
  var FACE = function (accent) {
    return 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 84 84"><circle cx="42" cy="44" r="36" fill="' + accent + '"/><circle cx="30" cy="40" r="5" fill="#fff"/><circle cx="54" cy="40" r="5" fill="#fff"/><circle cx="31" cy="41" r="2.4" fill="#111"/><circle cx="55" cy="41" r="2.4" fill="#111"/><path d="M30 55q12 10 24 0" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/></svg>')
  }
  // A font picked in the Hub (a free Google Font) that the website doesn't load itself.
  function loadFont() {
    var f = style.font
    if (!f || /^(arial|georgia|verdana|trebuchet ms|tahoma|inherit)$/i.test(f) || document.getElementById('tai-font')) return
    var l = document.createElement('link')
    l.id = 'tai-font'; l.rel = 'stylesheet'
    l.href = 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(f).replace(/%20/g, '+') + ':wght@400;600;700&display=swap'
    document.head.appendChild(l)
  }
  function mount() {
    loadFont()
    if (host && host.isConnected) return
    if (PREVIEW) { var old = document.querySelectorAll('[data-tutorial-ai]'); for (var o = 0; o < old.length; o++) old[o].remove() }
    host = document.createElement('div')
    host.setAttribute('data-tutorial-ai', '')
    root = host.attachShadow ? host.attachShadow({ mode: 'open' }) : host
    var st = document.createElement('style'); st.textContent = css(); root.appendChild(st)
    var wrap = document.createElement('div'); wrap.className = 'wrap'; root.appendChild(wrap)
    ui = { wrap: wrap, style: st }
    document.body.appendChild(host)
  }
  function unmount() { if (host) host.remove(); host = null; ui = {} }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e }
  function esc(s) { return String(s == null ? '' : s) }

  // ---------- the tour ----------
  var run = null // { t, i, target, preview }
  var timers = []
  function clearTimers() { timers.forEach(function (x) { clearInterval(x); clearTimeout(x) }); timers = [] }

  function progressKey() { return 'tai:' + SITE + ':' + who() }
  function localDone(t) { var p = readJson('l', progressKey(), {})[t.id]; return p && (p.status === 'finished' || p.status === 'skipped') && (p.v || 1) >= (t.version || 1) }
  function saveLocal(t, status, i) { var all = readJson('l', progressKey(), {}); all[t.id] = { status: status, step: i, v: t.version || 1 }; writeJson('l', progressKey(), all) }
  function report(t, status, i) {
    if (run && run.preview) { try { console.log('__TAI__' + JSON.stringify({ event: status, step: i })) } catch (e) {} ; return }
    saveLocal(t, status, i)
    if (SITE && t.id) post('widget.progress', { tutorial_id: t.id, user_id: who(), status: status, step: i }).catch(function () {})
  }

  function start(t, i, preview) {
    stop(true)
    style = (preview && preview.style) || style
    run = { t: t, i: i || 0, preview: !!preview }
    // Came here by tapping the last step's button on another page: this page is the next step's page.
    var fr = readJson('s', 'tai:from', null)
    if (fr && fr.step === run.i && fr.id === (t.id || 'draft') && fr.path !== currentPath()) run.from = fr.path
    mount()
    if (!preview && !i) report(t, 'started', 0)
    show()
    var lastPath = currentPath()
    timers.push(setInterval(function () {
      if (!run) return
      var p = currentPath()
      if (p !== lastPath) { lastPath = p; show() } else place()
    }, 350))
    addEventListener('resize', place); addEventListener('scroll', place, true)
  }
  function stop(silent) {
    clearTimers()
    removeEventListener('resize', place); removeEventListener('scroll', place, true)
    document.removeEventListener('click', onDocClick, true)
    unmount()
    run = null
    if (!silent) setTimeout(maybeStart, 500)
  }
  function persist() {
    if (!run) return
    if (run.preview) writeJson('s', 'tai:preview', { id: run.t.id || 'draft', i: run.i })
    else saveLocal(run.t, 'started', run.i)
  }
  function go(i) {
    if (!run) return
    var n = run.t.steps.length
    if (i >= n) { var t = run.t; report(t, 'finished', n); if (run.preview) writeJson('s', 'tai:preview', { id: t.id || 'draft', i: 0, done: true }); writeJson('s', 'tai:ended', 1); stop(true); return }
    run.i = Math.max(0, i); persist(); show()
  }
  // Skip ends the whole tour for good: no other tour starts by itself for this person afterwards.
  function skip() { if (!run) return; var t = run.t; var pv = run.preview; report(t, 'skipped', run.i); if (pv) writeJson('s', 'tai:preview', { id: t.id || 'draft', i: 0, done: true }); else { var all = readJson('l', progressKey(), {}); all._skipped = Date.now(); writeJson('l', progressKey(), all) } stop(true) }

  function onDocClick(e) {
    if (!run || !run.target) return
    if (run.target === e.target || run.target.contains(e.target)) tapped(run.i)
  }
  // The highlighted thing was tapped (by them, or by us for them): move on once the app has reacted.
  function tapped(at) {
    if (!run || run.moving === at) return
    run.moving = at
    run.from = currentPath()
    run.navWait = 0
    // Save the next step now: if the tap loads a whole new page, the tour carries on there.
    writeJson('s', 'tai:from', { path: run.from, step: at + 1, id: run.t.id || 'draft' })
    if (run.preview) writeJson('s', 'tai:preview', { id: run.t.id || 'draft', i: at + 1 })
    else saveLocal(run.t, 'started', at + 1)
    if (ui.wrap) ui.wrap.innerHTML = ''
    setTimeout(function () { if (run && run.i === at) go(at + 1) }, 60)
  }
  // Tapping anywhere (the dimmed background, or Next) moves on. On a "tap this" step we tap it for them,
  // so the app opens the next page or tab by itself.
  function advance() {
    if (!run) return
    var step = run.t.steps[run.i]
    if (step && step.action === 'click' && run.target && run.target.isConnected) {
      var t = run.target
      var c = (t.closest && t.closest('a[href],button,[role="button"],[role="tab"],[role="link"],[role="menuitem"],[onclick],label,summary')) || t
      var at = run.i
      try { c.click() } catch (e) {}
      // Some apps react to pointer events rather than click.
      if (run && run.i === at && run.moving !== at) tapped(at)
      return
    }
    // Next on a "this is that page" step: if the next step is on another page, take them there.
    var nx = run.t.steps[run.i + 1]
    if (nx && nx.path && !pathMatches(nx.path, currentPath())) run.take = true
    go(run.i + 1)
  }
  // Open a page of the app ourselves: in-app first (no reload), a full load if the app doesn't react.
  function openPage(path) {
    if (!path || path.indexOf(':') >= 0 || path.indexOf('*') >= 0) return false
    var before = document.body ? document.body.innerText.slice(0, 2000) : ''
    if (run) { run.from = currentPath(); run.navWait = 0; writeJson('s', 'tai:from', { path: run.from, step: run.i, id: run.t.id || 'draft' }) }
    try {
      history.pushState(history.state, '', path)
      dispatchEvent(new PopStateEvent('popstate', { state: history.state }))
    } catch (e) { location.href = path; return true }
    setTimeout(function () {
      var now = document.body ? document.body.innerText.slice(0, 2000) : ''
      if (now === before) location.href = path
    }, 2500)
    return true
  }

  // The page has finished loading: no spinner or skeleton showing, and the words on it stopped changing.
  var lastLen = -1, sameFor = 0, busySince = null
  var BUSY = '[aria-busy="true"],[role="progressbar"],[class*="animate-spin"],[class*="spinner" i],[class*="skeleton" i],[class*="loading" i],[class*="loader" i],[class*="shimmer" i],[class*="animate-pulse"]'
  function busyNow() {
    var all = document.querySelectorAll(BUSY)
    for (var i = 0; i < all.length && i < 200; i++) {
      var e = all[i]
      if (inUs(e) || /pulse-once/.test(e.getAttribute('class') || '')) continue
      var r = e.getBoundingClientRect()
      if (r.width < 12 || r.height < 12 || r.bottom < 0 || r.top > innerHeight) continue
      var cs = getComputedStyle(e)
      if (cs.visibility === 'hidden' || cs.display === 'none') continue
      // A small pulsing badge or dot is decoration, not a loading screen; spinners count at any size.
      var spin = /spin|spinner|progressbar|loader/i.test((e.getAttribute('class') || '') + (e.getAttribute('role') || ''))
      if (!spin && r.width * r.height < 2500) continue
      return true
    }
    return false
  }
  function settled(since) {
    if (busyNow()) {
      // Something that keeps "loading" for over 6 seconds is part of the page (an animation), not a loading screen.
      if (busySince === null) busySince = Date.now()
      if (Date.now() - busySince < 6000) { sameFor = 0; return false }
    } else busySince = null
    var len = document.body ? document.body.innerText.length : 0
    if (len === lastLen && len > 0) sameFor++; else sameFor = 0
    lastLen = len
    // Words that keep changing (a clock, a slideshow) shouldn't hold the tour up for long.
    return sameFor >= 3 || (since && Date.now() - since > 1200)
  }

  function show() {
    if (!run) return
    if (previewElsewhere()) return stop(true)
    clearTimeout(run.findTimer)
    var step = run.t.steps[run.i]
    if (!step) return go(run.i + 1)
    mount()
    ui.wrap.innerHTML = ''
    run.target = null
    // Wait out loading screens (when the app opens and between pages) before showing anything.
    // Same page as the last step, and nothing was tapped or opened: the page is already loaded, show it straight away.
    var calm = run.calm && run.calm === currentPath() && !run.from && !run.take && !run.back
    run.calm = null
    if (!run.waits) run.waitFrom = Date.now()
    if (!calm && !settled(run.waitFrom) && (run.waits = (run.waits || 0) + 1) < 90) { run.findTimer = setTimeout(show, 100); return }
    run.waits = 0
    var here = currentPath()
    run.alias = run.alias || readJson('s', 'tai:alias', {})
    var onPage = function (st) { return !st.path || pathMatches(st.path, here) || run.alias[st.path] === here }
    if (!onPage(step)) {
      // A tap is still opening the next page: wait for the address to change (about 2 seconds).
      if (run.from && here === run.from && (run.navWait = (run.navWait || 0) + 1) < 20) { run.findTimer = setTimeout(show, 100); return }
      // They went to another page (by the highlighted button or on their own): carry on with the first step for that page.
      for (var j = run.i + 1; !run.back && !run.take && j < run.t.steps.length; j++) {
        if (run.t.steps[j].path && pathMatches(run.t.steps[j].path, here)) { run.i = j; persist(); return show() }
      }
      var fixed = step.path && step.path.indexOf(':') < 0 && step.path.indexOf('*') < 0
      if (run.from && here !== run.from && step.path && !fixed) {
        // A tap opened one item of a list (e.g. /jobs/123 for /jobs/:id): this page is that step's page.
        run.alias[step.path] = here; writeJson('s', 'tai:alias', run.alias)
      } else if (fixed && !run.opened && (run.from || run.back || run.take)) {
        // The step is on another page: take them there.
        run.opened = step.path
        if (openPage(step.path)) { run.findTimer = setTimeout(show, 200); return }
      } else return paused(step)
    }
    run.from = null; run.opened = null; run.navWait = 0; run.moving = null; run.back = false; run.take = false
    var tries = 0
    var look = function () {
      if (!run || run.t.steps[run.i] !== step) return
      var target = step.target ? findTarget(step.target) : null
      if (!target && step.target && tries++ < 60) { run.findTimer = setTimeout(look, 100); return }
      draw(step, target)
    }
    look()
  }

  function paused(step) {
    var pill = el('div', 'pill fade')
    pill.appendChild(el('span', 'dot'))
    pill.appendChild(el('span', '', 'Tour paused'))
    var can = step.path && step.path.indexOf(':') < 0 && step.path.indexOf('*') < 0
    if (can) {
      var b = el('button', 'btn', 'Continue tour')
      b.onclick = function () { location.href = step.path }
      pill.appendChild(b)
    }
    var s = el('button', 'btn ghost', 'Skip')
    s.onclick = skip
    pill.appendChild(s)
    ui.wrap.appendChild(pill)
  }

  function draw(step, target) {
    ui.wrap.innerHTML = ''
    run.target = target
    run.calm = currentPath()
    if (target) {
      var r0 = target.getBoundingClientRect()
      if (r0.top < 0 || r0.bottom > innerHeight) { try { target.scrollIntoView({ block: 'center', behavior: 'smooth' }) } catch (e) { target.scrollIntoView() } }
      var hole = el('div', 'hole'); hole.appendChild(el('div', 'ring')); ui.wrap.appendChild(hole)
      ui.blocks = [0, 1, 2, 3].map(function () { var b = el('div', 'block'); b.onclick = advance; ui.wrap.appendChild(b); return b })
      ui.hole = hole
      document.removeEventListener('click', onDocClick, true)
      document.addEventListener('click', onDocClick, true)
    } else {
      ui.wrap.appendChild(el('div', 'shade fade'))
      var full = el('div', 'block'); full.style.inset = '0'; full.onclick = advance; ui.wrap.appendChild(full)
      ui.hole = null; ui.blocks = null
    }
    var hasWho = style.character !== 'none'
    var tip = el('div', 'tip fade' + (style.side === 'right' ? ' right' : '') + (hasWho ? '' : ' nowho'))
    if (hasWho) {
      var w = el('div', 'who'), img = el('img')
      img.src = style.character || FACE(style.accent || '#FF6B1A'); img.alt = ''
      w.appendChild(img); tip.appendChild(w)
    }
    var card = el('div', 'card')
    if (style.character_name) card.appendChild(el('p', 'name', esc(style.character_name)))
    card.appendChild(el('p', 'title', esc(step.title)))
    card.appendChild(el('p', 'text', esc(step.text)))
    var skipB = el('button', 'skip', 'Skip tour'); skipB.onclick = skip; card.appendChild(skipB)
    card.onclick = function (e) { if (e.target === card || e.target.className === 'text' || e.target.className === 'title') advance() }
    var foot = el('div', 'foot')
    var n = run.t.steps.length
    foot.appendChild(el('span', 'count', (run.i + 1) + ' of ' + n))
    if (run.i > 0) { var back = el('button', 'btn ghost', 'Back'); back.onclick = function () { var b = run.i - 1; if (b > 0 && run.t.steps[b].action === 'click' && run.t.steps[b].path !== run.t.steps[run.i].path) b--; run.back = true; go(b) }; foot.appendChild(back) }
    var next = el('button', 'btn', run.i === n - 1 ? 'Done' : 'Next'); next.onclick = advance
    foot.appendChild(next)
    card.appendChild(foot)
    tip.appendChild(card)
    ui.wrap.appendChild(tip)
    ui.tip = tip
    place()
    setTimeout(function () { try { next.focus({ preventScroll: true }) } catch (e) {} }, 50)
  }

  function place() {
    if (!run || !ui.tip) return
    var target = run.target
    var tipW = ui.tip.offsetWidth, tipH = ui.tip.offsetHeight, M = 12
    if (target && !target.isConnected) { show(); return }
    if (!target) {
      ui.tip.style.left = Math.max(M, (innerWidth - tipW) / 2) + 'px'
      ui.tip.style.top = Math.max(M, (innerHeight - tipH) / 2) + 'px'
      return
    }
    var r = target.getBoundingClientRect()
    var pad = 8, x = r.left - pad, y = r.top - pad, w = r.width + pad * 2, h = r.height + pad * 2, rad = 14
    var ratio = r.width / Math.max(1, r.height)
    if (r.width < 90 && r.height < 90 && ratio > 0.6 && ratio < 1.7) { var d = Math.max(r.width, r.height) + 22; x = r.left + r.width / 2 - d / 2; y = r.top + r.height / 2 - d / 2; w = h = d; rad = d / 2 }
    else if (r.height < 70) rad = h / 2
    var hs = ui.hole.style
    hs.left = x + 'px'; hs.top = y + 'px'; hs.width = w + 'px'; hs.height = h + 'px'; hs.borderRadius = rad + 'px'
    var b = ui.blocks
    var set = function (e, l, t, ww, hh) { e.style.left = l + 'px'; e.style.top = t + 'px'; e.style.width = Math.max(0, ww) + 'px'; e.style.height = Math.max(0, hh) + 'px' }
    set(b[0], 0, 0, innerWidth, y)
    set(b[1], 0, y + h, innerWidth, innerHeight - y - h)
    set(b[2], 0, y, x, h)
    set(b[3], x + w, y, innerWidth - x - w, h)
    // Bubble below, above, or beside the highlight; always on screen.
    var top, left = x + w / 2 - tipW / 2
    if (y + h + M + tipH < innerHeight) top = y + h + M
    else if (y - M - tipH > 0) top = y - M - tipH
    else { top = Math.min(Math.max(M, y + h / 2 - tipH / 2), innerHeight - tipH - M); left = x + w + M + tipW < innerWidth ? x + w + M : x - M - tipW }
    left = Math.min(Math.max(M, left), innerWidth - tipW - M)
    ui.tip.style.left = left + 'px'; ui.tip.style.top = Math.max(M, top) + 'px'
  }

  // ---------- when to start ----------
  var config = null
  function typeMatches(t) {
    var want = single(t.user_type)
    if (!want || want === 'everyone') return true
    if (user.type) return single(user.type) === want
    // Type not given by the site: tell user types apart by the page they land on.
    return !!t.start_path && t.start_path !== '/' && pathMatches(t.start_path, currentPath())
  }
  // Signed in, without the site telling us: the sign-in services most web apps use leave a mark in the browser
  // (Supabase, which Lovable apps use, Firebase, Auth0, Amazon Cognito), or the page shows a Log out button.
  function looksSignedIn() {
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i) || ''
        if (/^sb-.+-auth-token$|^firebase:authUser:|@@auth0spajs@@|^CognitoIdentityServiceProvider\..+\.LastAuthUser$|^supabase\.auth\.token$/.test(k) && (localStorage.getItem(k) || '').length > 20) return true
      }
    } catch (e) {}
    var els = document.querySelectorAll('button, a, [role="menuitem"], [role="button"]')
    for (var j = 0; j < els.length && j < 800; j++) if (/^\s*(log ?out|sign ?out|logout|signout)\s*$/i.test(els[j].textContent || '')) return true
    return false
  }
  function eligible(t) {
    if (t.done || localDone(t)) return false
    if (!typeMatches(t)) return false
    if (t.start_when === 'manual') return false
    if (t.start_when === 'first_login') {
      var signedIn = !!user.id || (!!t.start_path && t.start_path !== '/' && pathMatches(t.start_path, currentPath())) || ((!t.start_path || t.start_path === '/') && looksSignedIn())
      if (!signedIn) return false
    }
    // Start on its first page (or its start page).
    var first = t.start_path || (t.steps[0] && t.steps[0].path) || ''
    return !first || pathMatches(first, currentPath()) || !(t.steps[0] && t.steps[0].path)
  }
  function maybeStart() {
    if (run || !config || previewElsewhere()) return
    var list = config.tutorials || []
    // Pick up a tour that was left half way (e.g. after a page change).
    var prog = readJson('l', progressKey(), {})
    for (var i = 0; i < list.length; i++) {
      var p = prog[list[i].id]
      if (p && p.status === 'started' && (p.v || 1) >= (list[i].version || 1) && !list[i].done && (!user.type || typeMatches(list[i]))) return start(list[i], p.step || 0)
    }
    var want = (location.search.match(/[?&]tutorial=([^&]+)/) || [])[1]
    if (want) {
      want = norm(decodeURIComponent(want))
      var m = list.filter(function (t) { return (want === 'start' || want === 'restart' || norm(t.name) === want || t.id === want) && typeMatches(t) })[0] || list.filter(function (t) { return norm(t.name) === want || t.id === want })[0]
      if (m) return start(m, 0)
    }
    // After a skip (ever) or a finished tour (this visit), don't start another one by itself.
    if (prog._skipped || readJson('s', 'tai:ended', 0)) return
    for (var j = 0; j < list.length; j++) if (list[j].steps && list[j].steps.length && eligible(list[j])) return start(list[j], 0)
  }
  function load(force) {
    if (!SITE) return
    var ck = 'tai:cfg:' + SITE + ':' + who()
    var cached = !force && readJson('s', ck, null)
    if (cached && Date.now() - cached.at < 5 * 60 * 1000) { config = cached.c; style = config.style || {}; return maybeStart() }
    post('widget.config', { user_id: who(), user_type: user.type }).then(function (c) {
      if (!c || !c.tutorials) return
      if (c.script_version > VERSION && !window.__TAI_UPGRADING) {
        window.__TAI_UPGRADING = 1
        var s = document.createElement('script')
        s.src = (me && me.src ? me.src.split('?')[0] : 'https://cdn.jsdelivr.net/gh/Gemy17/AI-Business-Hub@main/widget/tutorial-ai.js') + '?v=' + c.script_version
        for (var a = 0; me && a < me.attributes.length; a++) if (me.attributes[a].name.indexOf('data-') === 0) s.setAttribute(me.attributes[a].name, me.attributes[a].value)
        window.__TAI_BOOTED = 0
        document.body.appendChild(s)
        return
      }
      config = c; style = c.style || {}
      writeJson('s', ck, { at: Date.now(), c: c })
      maybeStart()
    }).catch(function () {})
  }

  window.TutorialAI = {
    version: VERSION,
    identify: function (u) {
      u = u || {}
      var changed = String(u.id || '') !== user.id || String(u.type || '') !== user.type
      user = { id: String(u.id || ''), type: String(u.type || '') }
      if (changed && !run) load(true)
    },
    start: function (name) {
      if (!config) return load(true)
      var want = norm(name), list = config.tutorials || []
      var t = list.filter(function (x) { return want ? norm(x.name) === want || x.id === name : typeMatches(x) })[0] || list[0]
      if (t) start(t, 0)
    },
    stop: function () { if (run) skip() },
    reset: function () { try { store('l').removeItem(progressKey()) } catch (e) {} },
  }

  function boot() {
    if (PREVIEW && PREVIEW.tutorial) {
      var t = PREVIEW.tutorial
      var saved = readJson('s', 'tai:preview', null)
      var i = PREVIEW.fresh || !saved || saved.id !== (t.id || 'draft') ? (PREVIEW.step || 0) : saved.i
      if (!PREVIEW.fresh && saved && saved.done && saved.id === (t.id || 'draft')) return
      PREVIEW.fresh = false
      writeJson('s', 'tai:preview', { id: t.id || 'draft', i: i })
      start(t, i, PREVIEW)
      return
    }
    load(false)
    // Single-page apps: when someone signs in and lands on their home page, check again.
    var last = currentPath()
    setInterval(function () { var p = currentPath(); if (p !== last) { last = p; if (!run) maybeStart() } }, 600)
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot)
  else boot()
})()
