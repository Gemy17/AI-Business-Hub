/*! Visitor Pulse pop-up, by AI Business Hub.
 * Add to any website with one tag:
 *   <script src="https://cdn.jsdelivr.net/gh/Gemy17/AI-Business-Hub@main/widget/visitor-pulse.js?v=1" data-site="YOUR_SITE_KEY" async></script>
 * It asks visitors what they're looking for, sends them to the right page or explains what's there,
 * and records the answer for the business's Visitor Pulse dashboard. No AI is used.
 * Show it again on any page by adding ?pulse=show to the address, or call window.VisitorPulse.open().
 */
(function () {
  if (window.__visitorPulse) return
  window.__visitorPulse = true
  // Browsers keep a copy of this file for days. The server says which version is current, and an
  // older copy swaps itself for the new one. Bump this together with SCRIPT_VERSION in the server.
  var VERSION = 1
  var DEFAULT_API = 'https://jclxybujlsmbaevxpdim.supabase.co/functions/v1/pulse'
  var script = document.currentScript || document.querySelector('script[data-site][src*="visitor-pulse"]')
  if (!script) return
  var KEY = script.getAttribute('data-site')
  var API = script.getAttribute('data-api') || DEFAULT_API
  // The Hub's preview: shows straight away, records nothing, and takes its settings from the page.
  var PREVIEW = script.getAttribute('data-preview') === '1'
  if (!KEY && !PREVIEW) return

  var store = {
    get: function (k) { try { return localStorage.getItem('vpulse:' + KEY + ':' + k) } catch (e) { return null } },
    set: function (k, v) { try { localStorage.setItem('vpulse:' + KEY + ':' + k, v) } catch (e) {} },
    sget: function (k) { try { return sessionStorage.getItem('vpulse:' + KEY + ':' + k) } catch (e) { return null } },
    sset: function (k, v) { try { sessionStorage.setItem('vpulse:' + KEY + ':' + k, v) } catch (e) {} },
  }
  var visitor = store.get('visitor')
  if (!visitor) { visitor = 'v_' + Math.random().toString(36).slice(2) + Date.now().toString(36); store.set('visitor', visitor) }

  function call(action, data) {
    var body = Object.assign({ action: action, key: KEY, visitor_id: visitor, page_url: location.href, preview: PREVIEW || undefined }, data || {})
    return fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: true }).then(function (r) {
      return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Error'); return j })
    })
  }
  function event(kind, data) { if (!PREVIEW) call('widget.event', Object.assign({ kind: kind }, data || {})).catch(function () {}) }

  var SYSTEM = /^(arial|helvetica|georgia|verdana|tahoma|trebuchet ms|times new roman|system-ui|sans-serif|serif)$/i
  function loadFont(name) {
    if (!name || SYSTEM.test(name) || document.querySelector('link[data-vp-font="' + name + '"]')) return
    var l = document.createElement('link')
    l.rel = 'stylesheet'
    l.setAttribute('data-vp-font', name)
    l.href = 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(name).replace(/%20/g, '+') + ':wght@400;600;700&display=swap'
    document.head.appendChild(l)
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] }) }
  function fam(name, fallback) { return name ? '"' + String(name).replace(/["\\]/g, '') + '",' + fallback : fallback }
  var BASE_FONT = '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif'

  var host = null, root = null, card = null, cfg = null, st = null, closing = false

  function css() {
    var r = Math.max(0, Math.min(28, Number(st.radius) || 0))
    var br = Math.max(6, Math.min(999, r ? r - 4 : 10))
    var body = fam(st.font, BASE_FONT), head = fam(st.head_font || st.font, BASE_FONT)
    return ':host{all:initial}*{box-sizing:border-box;margin:0;font-family:' + body + '}' +
      '.dim{position:fixed;inset:0;background:rgba(0,0,0,.35);opacity:0;transition:opacity .3s}.dim.in{opacity:1}' +
      '.card{position:fixed;z-index:2;width:350px;max-width:calc(100vw - 32px);background:' + st.bg + ';color:' + st.ink + ';border-radius:' + (r + 4) + 'px;box-shadow:0 18px 50px rgba(0,0,0,.22),0 2px 8px rgba(0,0,0,.08);overflow:hidden;opacity:0;transform:translateY(18px) scale(.98);transition:opacity .32s cubic-bezier(.2,.8,.2,1),transform .32s cubic-bezier(.2,.8,.2,1)}' +
      '.card.in{opacity:1;transform:none}' +
      '.bottom-left{left:20px;bottom:20px}.bottom-right{right:20px;bottom:20px}.center{left:50%;top:50%;margin-left:-175px;margin-top:-170px}' +
      '@media (max-width:420px){.card{left:16px;right:16px;width:auto;bottom:16px;top:auto;margin:0}}' +
      '.top{background:' + st.accent + ';color:' + st.accent_ink + ';padding:16px 46px 15px 18px;display:flex;align-items:center;gap:11px;position:relative}' +
      '.logo{width:34px;height:34px;border-radius:9px;background:#fff;object-fit:contain;padding:3px;flex:none}' +
      '.hi{font-family:' + head + ';font-size:19px;font-weight:700;line-height:1.25;letter-spacing:-.01em}' +
      '.x{position:absolute;top:10px;right:10px;width:30px;height:30px;border:0;border-radius:50%;background:transparent;color:inherit;cursor:pointer;font-size:20px;line-height:30px;opacity:.75}.x:hover{opacity:1;background:rgba(127,127,127,.18)}' +
      '.in2{padding:16px 18px 18px}' +
      '.q{font-size:15.5px;font-weight:600;line-height:1.4;margin-bottom:12px}' +
      '.list{display:flex;flex-direction:column;gap:8px}' +
      '.ch{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;min-height:44px;padding:10px 14px;border:2px solid transparent;border-radius:' + br + 'px;background:' + st.button + ';color:' + st.button_ink + ';font-size:14.5px;font-weight:600;text-align:left;cursor:pointer;opacity:0;transform:translateY(6px);transition:opacity .3s,transform .3s,border-color .15s,filter .15s}' +
      '.ch.in{opacity:1;transform:none}.ch:hover{border-color:' + st.accent + ';filter:brightness(.97)}.ch:focus-visible{outline:3px solid ' + st.accent + ';outline-offset:2px}' +
      '.ch span.ar{opacity:.55;font-size:16px}' +
      '.ch.ghost{background:transparent;color:' + st.ink + ';border-color:rgba(127,127,127,.28)}' +
      'textarea{width:100%;min-height:76px;resize:vertical;padding:10px 12px;border-radius:' + br + 'px;border:1.5px solid rgba(127,127,127,.35);background:transparent;color:inherit;font-size:14.5px;line-height:1.4;outline:none}textarea:focus{border-color:' + st.accent + '}' +
      '.row{display:flex;gap:8px;margin-top:10px}' +
      '.go{flex:1;min-height:42px;border:0;border-radius:' + br + 'px;background:' + st.button + ';color:' + st.button_ink + ';font-size:14.5px;font-weight:700;cursor:pointer}.go:disabled{opacity:.5;cursor:default}' +
      '.back{min-height:42px;padding:0 14px;border:0;border-radius:' + br + 'px;background:transparent;color:' + st.muted + ';font-size:14px;cursor:pointer}' +
      '.msg{font-size:15px;line-height:1.5}' +
      '.done{display:flex;align-items:center;gap:10px;font-size:15px;font-weight:600}' +
      '.tick{width:30px;height:30px;border-radius:50%;background:' + st.accent + ';color:' + st.accent_ink + ';display:grid;place-items:center;font-size:16px;flex:none;animation:pop .4s cubic-bezier(.2,1.4,.4,1)}' +
      '@keyframes pop{from{transform:scale(.3)}to{transform:none}}' +
      '.fade{animation:fade .25s ease}@keyframes fade{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}' +
      '@media (prefers-reduced-motion:reduce){.card,.ch,.dim{transition:none}.tick,.fade{animation:none}}'
  }

  function build() {
    if (host) host.remove()
    host = document.createElement('div')
    host.setAttribute('data-visitor-pulse', '')
    host.style.cssText = 'position:fixed;z-index:2147482999;inset:auto;'
    root = host.attachShadow ? host.attachShadow({ mode: 'open' }) : host
    var pos = st.position || 'bottom-left'
    root.innerHTML = '<style>' + css() + '</style>' + (pos === 'center' ? '<div class="dim"></div>' : '') +
      '<div class="card ' + pos + '" role="dialog" aria-label="' + esc(cfg.question || 'Quick question') + '">' +
      '<div class="top">' + (st.logo ? '<img class="logo" alt="" src="' + esc(st.logo) + '">' : '') + '<p class="hi"></p><button class="x" aria-label="Close">&times;</button></div>' +
      '<div class="in2"></div></div>'
    document.body.appendChild(host)
    card = root.querySelector('.card')
    root.querySelector('.hi').textContent = cfg.greeting || 'Hi there!'
    root.querySelector('.x').onclick = function () { close(true) }
    var dim = root.querySelector('.dim')
    if (dim) dim.onclick = function () { close(true) }
    ask()
    requestAnimationFrame(function () { requestAnimationFrame(function () { card.classList.add('in'); if (dim) dim.classList.add('in') }) })
  }

  function body(html) { var b = root.querySelector('.in2'); b.innerHTML = html; b.classList.remove('fade'); void b.offsetWidth; b.classList.add('fade'); return b }

  function ask() {
    var choices = (cfg.choices || []).slice()
    var b = body('<p class="q"></p><div class="list"></div>')
    b.querySelector('.q').textContent = cfg.question || 'What are you looking for today?'
    var list = b.querySelector('.list')
    choices.forEach(function (c) { list.appendChild(choiceBtn(c.label, function () { pick(c) })) })
    if (cfg.other !== false) list.appendChild(choiceBtn('Other', other, true))
    var btns = list.querySelectorAll('.ch')
    for (var i = 0; i < btns.length; i++) (function (el, i) { setTimeout(function () { el.classList.add('in') }, 90 + i * 55) })(btns[i], i)
  }
  function choiceBtn(label, fn, ghost) {
    var el = document.createElement('button')
    el.className = 'ch' + (ghost ? ' ghost' : '')
    el.innerHTML = '<span></span><span class="ar">&rsaquo;</span>'
    el.firstChild.textContent = label
    el.onclick = fn
    return el
  }

  function samePage(url) {
    try { var u = new URL(url, location.href); return u.host === location.host && u.pathname.replace(/\/$/, '') === location.pathname.replace(/\/$/, '') } catch (e) { return true }
  }

  function pick(c) {
    event('answered', { choice_id: c.id })
    var goTo = c.url && !samePage(c.url) ? c.url : ''
    if (c.action === 'go' && goTo) {
      var b = body('<p class="msg"></p>')
      b.querySelector('.msg').textContent = c.message || ('Great! Taking you there now...')
      if (!PREVIEW) setTimeout(function () { location.href = goTo }, 1100)
      else setTimeout(function () { thanks() }, 1400)
      return
    }
    if (c.message) {
      var b2 = body('<p class="msg"></p><div class="row"></div>')
      b2.querySelector('.msg').textContent = c.message
      var row = b2.querySelector('.row')
      if (goTo) {
        var g = document.createElement('button'); g.className = 'go'; g.textContent = 'Take me there'
        g.onclick = function () { if (!PREVIEW) location.href = goTo; else thanks() }
        row.appendChild(g)
      }
      var ok = document.createElement('button'); ok.className = goTo ? 'back' : 'go'; ok.textContent = goTo ? 'No thanks' : 'Got it'
      ok.onclick = function () { thanks() }
      row.appendChild(ok)
      return
    }
    thanks()
  }

  function other() {
    var b = body('<p class="q"></p><textarea maxlength="300"></textarea><div class="row"><button class="back">Back</button><button class="go" disabled>Send</button></div>')
    b.querySelector('.q').textContent = cfg.other_prompt || 'What are you looking for?'
    var ta = b.querySelector('textarea'), send = b.querySelector('.go')
    ta.oninput = function () { send.disabled = !ta.value.trim() }
    setTimeout(function () { try { ta.focus() } catch (e) {} }, 50)
    b.querySelector('.back').onclick = ask
    send.onclick = function () { event('answered', { choice_id: 'other', other: ta.value.trim() }); thanks() }
  }

  function thanks() {
    var b = body('<div class="done"><span class="tick">&#10003;</span><span class="t"></span></div>')
    b.querySelector('.t').textContent = cfg.thanks || 'Thanks for letting us know!'
    setTimeout(function () { close(false) }, PREVIEW ? 2600 : 2200)
  }

  function close(byVisitor) {
    if (closing || !card) return
    closing = true
    if (byVisitor) event('closed')
    card.classList.remove('in')
    var dim = root.querySelector('.dim'); if (dim) dim.classList.remove('in')
    setTimeout(function () {
      if (host) host.remove(); host = null; card = null; closing = false
      if (PREVIEW) setTimeout(open, 1600)
    }, 340)
  }

  function open() {
    if (!cfg || card) return
    build()
    store.set('seen', String(Date.now()))
    store.sset('seen', '1')
    event('shown')
  }

  function onThisPage(when) {
    if (when.pages !== 'list' || !(when.paths || []).length) return true
    var p = location.pathname
    return when.paths.some(function (x) {
      try { x = new URL(x, location.href).pathname } catch (e) {}
      x = String(x).replace(/\/$/, '')
      return x === '' ? p === '/' || p === '' : p === x || p.indexOf(x + '/') === 0
    })
  }

  function shouldShow() {
    if (/[?&]pulse=show\b/.test(location.search)) return true
    var when = cfg.when || {}
    if (!onThisPage(when)) return false
    var how = when.how_often || 'once'
    if (how === 'always') return !store.sget('seen-' + location.pathname)
    if (how === 'every_visit') return !store.sget('seen')
    return !store.get('seen')
  }

  function start(c, s) {
    cfg = c || {}
    st = Object.assign({ accent: '#FF6B1A', accent_ink: '#FFFFFF', bg: '#FFFFFF', ink: '#111111', muted: '#666666', button: '#F4F4F2', button_ink: '#111111', radius: 14, position: 'bottom-left', font: '', head_font: '', logo: '' }, s || {})
    loadFont(st.font); loadFont(st.head_font)
    window.VisitorPulse = { open: open, version: VERSION }
    if (PREVIEW) { setTimeout(open, 350); return }
    if (!shouldShow()) return
    var delay = Math.max(0, Number((cfg.when || {}).delay) || 0) * 1000
    setTimeout(function () {
      if ((cfg.when || {}).how_often === 'always') store.sset('seen-' + location.pathname, '1')
      open()
    }, delay)
  }

  if (PREVIEW) {
    var p = window.__vpPreview || {}
    start(p.config, p.style)
    return
  }

  call('widget.config').then(function (r) {
    if (r.script_version > VERSION && !window.__visitorPulseNew) {
      // A newer pop-up exists: load it instead of this old copy.
      window.__visitorPulseNew = true
      window.__visitorPulse = false
      var s = document.createElement('script')
      s.src = (script.src || '').replace(/([?&])v=\d+/, '$1v=' + r.script_version) + ((script.src || '').indexOf('v=') < 0 ? (script.src.indexOf('?') < 0 ? '?' : '&') + 'v=' + r.script_version : '')
      s.async = true
      s.setAttribute('data-site', KEY)
      if (script.getAttribute('data-api')) s.setAttribute('data-api', API)
      document.head.appendChild(s)
      return
    }
    if (!r.live) return
    if (!r.config || !(r.config.choices || []).length) return
    start(r.config, r.style)
  }).catch(function () {})
})()
