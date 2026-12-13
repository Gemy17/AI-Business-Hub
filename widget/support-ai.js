/*! Support AI chat bubble, by AI Business Hub.
 * Add to any website or web app with one tag:
 *   <script src="https://cdn.jsdelivr.net/gh/Gemy17/AI-Business-Hub@main/widget/support-ai.js?v=3" data-bot="YOUR_BOT_KEY" async></script>
 * Optional: data-api="https://<project>.supabase.co/functions/v1/support", data-position="left".
 * Sites with logins: add data-user="THE_USER_ID" (and data-user-name="Sam"), or call
 *   window.SupportAI.identify('THE_USER_ID', 'Sam') after sign-in, so each user has their own private chat.
 */
(function () {
  if (window.__supportAI) return
  window.__supportAI = true
  // Browsers keep a copy of this file for days. The server says which version is current, and an
  // older copy swaps itself for the new one straight away. Bump this together with WIDGET_VERSION in the server.
  var VERSION = 9
  var DEFAULT_API = 'https://jclxybujlsmbaevxpdim.supabase.co/functions/v1/support'
  var script = document.currentScript || document.querySelector('script[data-bot]')
  if (!script) return
  var KEY = script.getAttribute('data-bot')
  var API = script.getAttribute('data-api') || DEFAULT_API
  var LEFT = script.getAttribute('data-position') === 'left'
  if (!KEY) return

  var store = {
    get: function (k) { try { return localStorage.getItem('supportai:' + KEY + ':' + k) } catch (e) { return null } },
    set: function (k, v) { try { v == null ? localStorage.removeItem('supportai:' + KEY + ':' + k) : localStorage.setItem('supportai:' + KEY + ':' + k, v) } catch (e) {} },
  }
  // Each person gets their own private chat: signed-in users by their user id, everyone else by a random id kept in this browser.
  var anon = store.get('visitor')
  if (!anon) { anon = 'v_' + Math.random().toString(36).slice(2) + Date.now().toString(36); store.set('visitor', anon) }
  var userId = script.getAttribute('data-user') || ''
  var userName = script.getAttribute('data-user-name') || ''
  // Which kind of user they're signed in as (e.g. Junior), so answers are just for them.
  var userType = script.getAttribute('data-user-type') || ''
  // The Hub's "Try it first" preview is a small window that stands for a full page (e.g. 1280x800), so the spot
  // the owner dragged the bubble to is scaled down to fit it.
  var PREVIEW = /^(\d+)x(\d+)$/.exec(script.getAttribute('data-preview') || '')
  var visitor = userId ? 'u_' + String(userId).slice(0, 90) : anon
  var EXPIRE_MS = 30 * 60 * 1000 // a chat disappears after 30 minutes with no messages
  function touch() { store.set('seen:' + visitor, String(Date.now())) }
  function expired() { var t = Number(store.get('seen:' + visitor) || 0); return !t || Date.now() - t > EXPIRE_MS }
  // Every time the bubble is opened a fresh, private chat starts. Old chats stay with the business's team, not on screen.
  var convId = null
  var lastId = 0
  var status = 'ai'
  var cfg = { bot_name: 'Support', greeting: 'Hi! How can I help?', accent: '#FF6B1A' }
  var shown = {}
  var pollTimer = null
  var sending = false
  // Chat history (the business owner picks: off, on for everyone, or each person chooses).
  // The list of saved chats lives in this browser, per person, so nobody else can look them up.
  var histMode = 'off'
  function readList(k) { try { return JSON.parse(store.get(k + ':' + visitor) || '[]') } catch (e) { return [] } }
  function writeList(k, list) { store.set(k + ':' + visitor, list.length ? JSON.stringify(list.slice(0, 50)) : null) }
  function saving() { return histMode === 'on' || (histMode === 'choose' && store.get('save:' + visitor) === '1') }
  function remember(id) {
    if (!id || !saving()) return
    var list = readList('hist').filter(function (x) { return x !== id }); list.unshift(id); writeList('hist', list)
  }

  // What page the visitor is on (its title and main heading), so the assistant knows which part of the site or app
  // they're in, e.g. the Junior or the Poster side.
  function pageHint() {
    var h = document.querySelector('h1') || document.querySelector('h2')
    return ((document.title || '') + (h ? ' | ' + h.textContent : '')).replace(/\s+/g, ' ').trim().slice(0, 200)
  }
  function call(action, data) {
    var body = Object.assign({ action: action, key: KEY, visitor_id: visitor, visitor_name: userName || undefined, visitor_type: userType || undefined, page_url: location.href, page_hint: pageHint() }, data || {})
    return fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(function (r) {
      return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Error'); return j })
    })
  }

  // ---------- UI ----------
  var host = document.createElement('div')
  host.style.cssText = 'position:fixed;z-index:2147483000;bottom:20px;' + (LEFT ? 'left' : 'right') + ':20px;'
  var root = host.attachShadow ? host.attachShadow({ mode: 'open' }) : host
  root.innerHTML = '<style>' +
    ':host{all:initial}*{box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}' +
    '.btn{width:60px;height:60px;border-radius:50%;border:0;cursor:pointer;background:var(--a);color:#fff;box-shadow:0 8px 28px rgba(0,0,0,.25);display:grid;place-items:center;transition:transform .2s}' +
    '.btn:hover{transform:scale(1.06)}.btn svg{width:28px;height:28px}' +
    '.dot{position:absolute;top:2px;' + (LEFT ? 'left' : 'right') + ':2px;width:14px;height:14px;border-radius:50%;background:#e11d48;border:2px solid #fff;display:none}' +
    '.panel{position:absolute;bottom:76px;' + (LEFT ? 'left' : 'right') + ':0;width:370px;max-width:calc(100vw - 32px);height:560px;max-height:calc(100vh - 120px);background:#fff;color:#111;border-radius:18px;box-shadow:0 18px 60px rgba(0,0,0,.28);display:flex;flex-direction:column;overflow:hidden;opacity:0;transform:translateY(12px) scale(.98);pointer-events:none;transition:opacity .2s,transform .2s}' +
    '.panel.open{opacity:1;transform:none;pointer-events:auto}' +
    '.head{background:var(--a);color:#fff;padding:12px 10px 12px 12px;display:flex;align-items:center;gap:8px}.head.h .av{display:none}' +
    '.new{display:flex;align-items:center;gap:4px;flex:none;background:rgba(255,255,255,.18);border:0;color:#fff;border-radius:999px;padding:6px 10px 6px 8px;font-size:12.5px;font-weight:600;cursor:pointer;white-space:nowrap}.new:hover{background:rgba(255,255,255,.3)}' +
    '.typing .t{font-size:13px;color:#555;margin-right:6px}' +
    '.av{width:36px;height:36px;border-radius:50%;background:rgba(255,255,255,.22);display:grid;place-items:center;font-weight:700}' +
    '.ht{flex:1;min-width:0}.hn{font-weight:650;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.hs{font-size:12.5px;opacity:.85;margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.x{background:none;border:0;color:#fff;cursor:pointer;opacity:.85;font-size:22px;line-height:1;padding:4px}' +
    '.body{flex:1;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:8px;background:#f7f7f6}' +
    '.m{max-width:85%;padding:10px 13px;border-radius:16px;font-size:14px;line-height:1.45;white-space:pre-wrap;word-wrap:break-word}' +
    '.m.v{align-self:flex-end;background:var(--a);color:#fff;border-bottom-right-radius:5px}' +
    '.m.ai,.m.team{align-self:flex-start;background:#fff;border:1px solid #e8e8e6;border-bottom-left-radius:5px}' +
    '.who{font-size:11px;color:#6b6b68;margin:4px 4px -4px;align-self:flex-start}' +
    '.typing{align-self:flex-start;background:#fff;border:1px solid #e8e8e6;border-radius:16px;padding:10px 14px;display:flex;align-items:center;gap:4px}' +
    '.typing i{width:6px;height:6px;border-radius:50%;background:#a3a3a0;animation:b 1s infinite}.typing i:nth-child(2){animation-delay:.15s}.typing i:nth-child(3){animation-delay:.3s}' +
    '@keyframes b{0%,60%,100%{transform:none;opacity:.5}30%{transform:translateY(-4px);opacity:1}}' +
    '.note{align-self:center;font-size:12px;color:#6b6b68;background:#efefed;border-radius:999px;padding:5px 11px;text-align:center}' +
    '.contact{background:#fff;border:1px solid #e8e8e6;border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:8px;font-size:13px}' +
    '.contact input{border:1px solid #e0e0de;border-radius:10px;padding:9px 10px;font-size:14px;outline:none}.contact input:focus{border-color:var(--a)}' +
    '.contact button{background:#111;color:#fff;border:0;border-radius:10px;padding:9px;font-size:14px;cursor:pointer}' +
    '.rate{align-self:stretch;background:#fff;border:1px solid #e8e8e6;border-radius:14px;padding:10px 12px;display:flex;align-items:center;gap:8px;font-size:13px;color:#333}' +
    '.rate span{flex:1}.rate button{border:1px solid #e0e0de;background:#fff;border-radius:999px;padding:6px 12px;font-size:13px;cursor:pointer;color:#111}.rate button:hover{border-color:var(--a)}' +
    '.human{display:block;width:100%;border:0;border-top:1px solid #ececea;background:#fff;color:#555;font-size:12.5px;padding:8px;cursor:pointer}.human:hover{color:var(--a)}.human[hidden]{display:none}' +
    '.foot{display:flex;gap:8px;padding:12px;border-top:1px solid #ececea;background:#fff}' +
    '.foot textarea{flex:1;resize:none;border:1px solid #e0e0de;border-radius:12px;padding:10px 12px;font-size:14px;max-height:110px;outline:none;line-height:1.35}' +
    '.foot textarea:focus{border-color:var(--a)}' +
    '.send{width:42px;border:0;border-radius:12px;background:var(--a);color:#fff;cursor:pointer;display:grid;place-items:center}.send:disabled{opacity:.4;cursor:default}' +
    '.hbtn{background:rgba(255,255,255,.18);border:0;color:#fff;border-radius:999px;width:32px;height:32px;display:none;place-items:center;cursor:pointer;flex:none}.hbtn:hover{background:rgba(255,255,255,.3)}.hbtn.on{display:grid}' +
    '.hsave{display:none;align-items:center;gap:5px;font-size:11.5px;font-weight:600;cursor:pointer;flex:none}.hsave.on{display:flex}.hsave .sw{width:32px;height:19px;background:rgba(255,255,255,.3)}.hsave .sw:after{width:13px;height:13px}.hsave .sw.on{background:#fff}.hsave .sw.on:after{left:16px;background:var(--a)}' +
    '.hist{position:absolute;left:0;right:0;top:62px;bottom:0;background:#fff;display:none;flex-direction:column;z-index:2}.hist.open{display:flex}' +
    '.hh{display:flex;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid #ececea;font-size:14px;font-weight:650;color:#111}.hh span{flex:1}.hh button{border:0;background:none;color:#555;font-size:13px;cursor:pointer}' +
    '.save{display:flex;align-items:center;gap:10px;padding:10px 14px;border-bottom:1px solid #ececea;font-size:13px;color:#333}.save span{flex:1}' +
    '.sw{width:38px;height:22px;border-radius:999px;background:#d4d4d2;border:0;position:relative;cursor:pointer;flex:none}.sw:after{content:"";position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:#fff;transition:left .15s}.sw.on{background:var(--a)}.sw.on:after{left:19px}' +
    '.tabs{display:flex;gap:6px;padding:10px 14px 0}.tabs button{border:1px solid #e0e0de;background:#fff;border-radius:999px;padding:5px 11px;font-size:12.5px;cursor:pointer;color:#333}.tabs button.on{background:#111;color:#fff;border-color:#111}' +
    '.list{flex:1;overflow-y:auto;padding:8px}.it{display:flex;align-items:center;gap:8px;padding:10px;border-radius:12px;cursor:pointer}.it:hover{background:#f4f4f2}.it .tt{flex:1;min-width:0}.it .t1{font-size:13.5px;color:#111;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.it .t2{font-size:11.5px;color:#888;margin-top:2px}' +
    '.it .ib{border:0;background:none;color:#888;font-size:12px;cursor:pointer;padding:4px 6px;border-radius:8px}.it .ib:hover{background:#e9e9e7;color:#111}.empty{text-align:center;color:#888;font-size:13px;padding:30px 16px}' +
    '.brand{text-align:center;font-size:11px;color:#a3a3a0;padding:0 0 8px;background:#fff}' +
    // Phones: a sheet above the button (not the whole screen), and 16px text so iPhones don't zoom in while typing.
    '@media (max-width:480px){.panel{position:fixed!important;left:8px!important;right:8px!important;top:auto!important;bottom:8px!important;width:auto;max-width:none;height:min(80vh,620px);max-height:calc(100dvh - 16px)!important;border-radius:16px}.panel.open~.btn{display:none}}' +
    '@media (max-width:480px),(pointer:coarse){.foot textarea{font-size:16px}}' +
    '</style>' +
    '<div class="panel" part="panel"><div class="head"><button class="hbtn" title="Your past chats" aria-label="Your past chats"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/></svg></button><div class="av"></div><div class="ht"><div class="hn"></div><div class="hs">Here to help</div></div><label class="hsave" title="Save my chats on this device"><span>Save</span><button class="sw" aria-label="Save my chats"></button></label><button class="new" title="Start a new chat"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>New</button><button class="x" aria-label="Close">\u00d7</button></div>' +
    '<div class="hist"><div class="hh"><span>Your chats</span><button class="hclose">Back to chat</button></div><div class="tabs"><button data-t="hist" class="on">Chats</button><button data-t="arch">Archived</button></div><div class="list"></div></div>' +
    '<div class="body"></div>' +
    '<button class="human">Talk to a person</button>' +
    '<div class="foot"><textarea rows="1" placeholder="Type your question\u2026"></textarea><button class="send" aria-label="Send"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button></div>' +
    '<div class="brand">Powered by AI Business Hub</div></div>' +
    '<button class="btn" aria-label="Open chat"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg><span class="dot"></span></button>'
  var $ = function (s) { return root.querySelector(s) }
  var panel = $('.panel'), body = $('.body'), input = $('textarea'), sendBtn = $('.send'), dot = $('.dot'), humanBtn = $('.human')
  var rateEl = null

  function applyCfg() {
    host.style.setProperty('--a', cfg.accent || '#FF6B1A')
    $('.hn').textContent = cfg.bot_name || 'Support'
    $('.av').textContent = (cfg.bot_name || 'S').charAt(0).toUpperCase()
  }
  function scroll() { body.scrollTop = body.scrollHeight }
  function bubble(role, text) {
    if (role === 'team') { var w = document.createElement('div'); w.className = 'who'; w.textContent = 'Team member'; body.appendChild(w) }
    var d = document.createElement('div')
    d.className = 'm ' + (role === 'visitor' ? 'v' : role)
    d.textContent = text
    body.appendChild(d); scroll()
  }
  function note(text) { var n = document.createElement('div'); n.className = 'note'; n.textContent = text; body.appendChild(n); scroll() }
  var typingEl = null
  // Dots while it looks for a saved answer; "One moment" while the AI works one out.
  function typing(on, label) {
    if (on && !typingEl) { typingEl = document.createElement('div'); typingEl.className = 'typing'; typingEl.innerHTML = '<span class="t"></span><i></i><i></i><i></i>'; body.appendChild(typingEl) }
    if (on) { var t = typingEl.querySelector('.t'); t.textContent = label || ''; t.style.display = label ? '' : 'none'; body.appendChild(typingEl); scroll() }
    if (!on && typingEl) { typingEl.remove(); typingEl = null }
  }
  function show(list) {
    list.forEach(function (m) {
      if (shown[m.id]) return
      shown[m.id] = 1
      lastId = Math.max(lastId, m.id)
      bubble(m.role, m.content)
      if (!panel.classList.contains('open') && m.role === 'team') dot.style.display = 'block'
    })
  }
  function setStatus(s) {
    status = s
    humanBtn.hidden = s === 'waiting' || s === 'human'
    if (s !== 'ai') hideRate()
    $('.hs').textContent = s === 'waiting' ? 'A team member will reply here' : s === 'human' ? 'Chatting with the team' : 'Here to help'
    if (s === 'waiting' || s === 'human') startPoll(); else stopPoll()
  }
  function hideRate() { if (rateEl) { rateEl.remove(); rateEl = null } }
  function askRating() {
    hideRate()
    if (status !== 'ai' || !convId) return
    rateEl = document.createElement('div'); rateEl.className = 'rate'
    rateEl.innerHTML = '<span>Did we answer your question?</span><button data-v="yes">Yes</button><button data-v="no">No</button>'
    Array.prototype.forEach.call(rateEl.querySelectorAll('button'), function (b) {
      b.onclick = function () {
        var yes = b.getAttribute('data-v') === 'yes'
        hideRate()
        call('widget.rate', { conversation_id: convId, helpful: yes, after_id: lastId }).then(function (r) { show(r.messages); setStatus(r.status) }).catch(function () {})
      }
    })
    body.appendChild(rateEl); scroll()
  }
  function talkToPerson() {
    if (sending) return
    hideRate()
    if (!convId) { input.value = 'I\u2019d like to talk to a person, please.'; send(true); return }
    sending = true
    call('widget.human', { conversation_id: convId, after_id: lastId }).then(function (r) { show(r.messages); setStatus(r.status) })
      .catch(function (e) { note(e.message || 'Couldn\u2019t reach the team. Please try again.') })
      .then(function () { sending = false })
  }
  function startPoll() { if (!pollTimer) pollTimer = setInterval(poll, 4000) }
  function stopPoll() { if (pollTimer) { clearInterval(pollTimer); pollTimer = null } }
  function poll() {
    if (!convId) return
    call('widget.poll', { conversation_id: convId, after_id: lastId }).then(function (r) { show(r.messages); setStatus(r.status) }).catch(function () {})
  }
  function send(wantPerson) {
    var text = input.value.trim()
    if (!text || sending) return
    hideRate()
    sending = true; sendBtn.disabled = true
    input.value = ''; input.style.height = ''
    var tmp = document.createElement('div'); tmp.className = 'm v'; tmp.textContent = text; body.appendChild(tmp); scroll()
    if (status !== 'human') typing(true)
    touch()
    call('widget.send', { conversation_id: convId, text: text, page_url: location.href, after_id: lastId, two_step: true }).then(function (r) {
      tmp.remove()
      if (!convId) { body.innerHTML = '' }
      convId = r.conversation_id; store.set('conv:' + visitor, convId); touch(); remember(convId)
      show(r.messages)
      if (!r.needs_ai) return r
      // No saved answer fits: the AI works one out.
      typing(true, 'One moment\u2026')
      return call('widget.ai', { conversation_id: convId, after_id: lastId })
    }).then(function (r) {
      typing(false)
      show(r.messages); setStatus(r.status)
      var last = r.messages[r.messages.length - 1]
      if (wantPerson === true && r.status === 'ai') { sending = false; talkToPerson(); return }
      if (r.status === 'ai' && last && last.role === 'ai') askRating()
      if (r.status !== 'human') typing(false)
    }).catch(function (e) {
      typing(false); note(e.message || 'Couldn\u2019t send. Please try again.')
    }).then(function () { sending = false; sendBtn.disabled = false; input.focus() })
  }
  function newChat() {
    stopPoll(); hideRate(); typing(false)
    convId = null; lastId = 0; shown = {}
    store.set('conv:' + visitor, null); store.set('seen:' + visitor, null)
    body.innerHTML = ''
    setStatus('ai')
    bubble('ai', cfg.greeting)
  }
  function refreshCfg() {
    call('widget.config').then(function (c) {
      if (c.widget_version > VERSION && !panel.classList.contains('open') && upgrade(c.widget_version)) return
      cfg = c; applyCfg(); applyPlacement(c.placement); histMode = c.history_mode || 'off'; applyHistMode()
    }).catch(function () {})
  }
  // The owner picks where the bubble sits (Install & settings). It stays in that spot as people scroll.
  var placed = null
  function applyPlacement(p) {
    if (p) placed = p
    p = placed
    if (!p || (p.side !== 'left' && p.side !== 'right')) return
    var side = p.side, other = side === 'left' ? 'right' : 'left'
    var w = window.innerWidth, h = window.innerHeight
    var phone = !PREVIEW && w <= 480
    var x = Number(p.x) || 20, y = Number(p.y) || 20
    if (PREVIEW) { x = x * w / Number(PREVIEW[1]); y = y * h / Number(PREVIEW[2]) }
    // On phones the owner's spot is kept at the same height up the screen (the editor stands for an 800px-high
    // page), close to the same edge. It's fixed, so it stays there as people scroll.
    if (phone) { x = Math.min(x, 16); y = y * h / 800 }
    // Never off the screen, whatever its size.
    x = Math.max(8, Math.min(x, w - 76)); y = Math.max(8, Math.min(y, h - 76))
    host.style[side] = Math.round(x) + 'px'; host.style[other] = 'auto'; host.style.bottom = Math.round(y) + 'px'
    panel.style[side] = '0'; panel.style[other] = 'auto'
    dot.style[side] = '2px'; dot.style[other] = 'auto'
  }
  window.addEventListener('resize', function () { applyPlacement(); if (panel.classList.contains('open')) fitPanel() })
  // Open the panel upwards, or downwards when the bubble sits high up the page.
  function fitPanel() {
    var r = host.getBoundingClientRect(), above = r.top - 16, below = window.innerHeight - r.bottom - 16
    if (above >= 360 || above >= below) { panel.style.top = 'auto'; panel.style.bottom = '76px'; panel.style.maxHeight = Math.max(260, above - 16) + 'px' }
    else { panel.style.bottom = 'auto'; panel.style.top = '76px'; panel.style.maxHeight = Math.max(260, below - 16) + 'px' }
  }
  function open() {
    refreshCfg(); fitPanel()
    if (!sending && convId && expired()) newChat()
    panel.classList.add('open'); dot.style.display = 'none'
    setTimeout(function () { input.focus() }, 150)
  }
  $('.btn').onclick = function () { panel.classList.contains('open') ? panel.classList.remove('open') : open() }
  $('.x').onclick = function () { panel.classList.remove('open') }
  sendBtn.onclick = function () { send() }
  humanBtn.onclick = talkToPerson
  input.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } })
  input.addEventListener('input', function () { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 110) + 'px' })

  applyCfg()
  ;(document.body || document.documentElement).appendChild(host)
  // Pick up this person's chat if it's still recent, otherwise start fresh.
  function restore() {
    stopPoll(); hideRate(); typing(false)
    var saved = store.get('conv:' + visitor)
    if (!saved || expired()) { newChat(); return }
    convId = saved; lastId = 0; shown = {}; body.innerHTML = ''
    call('widget.poll', { conversation_id: convId, after_id: 0 }).then(function (r) {
      show(r.messages); setStatus(r.status)
      var last = r.messages[r.messages.length - 1]
      if (r.status === 'ai' && !r.rating && r.messages.length > 1 && last && last.role === 'ai') askRating()
    }).catch(function () { newChat() })
  }
  $('.new').onclick = function () { if (!sending) { closeHist(); newChat(); input.focus() } }

  // ---------- chat history ----------
  var histEl = $('.hist'), listEl = $('.list'), swEl = $('.sw'), tab = 'hist'
  function applyHistMode() {
    // On for everyone: history button always. Customers choose: a Save switch top right, and the history button only while it's on.
    var showHist = saving()
    $('.hbtn').classList.toggle('on', showHist)
    $('.head').classList.toggle('h', showHist)
    $('.hsave').classList.toggle('on', histMode === 'choose')
    swEl.classList.toggle('on', saving())
    if (!showHist) closeHist()
    else remember(convId)
  }
  function closeHist() { histEl.classList.remove('open') }
  function when(iso) { try { var d = new Date(iso); return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ', ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) } catch (e) { return '' } }
  function renderHist() {
    Array.prototype.forEach.call(root.querySelectorAll('.tabs button'), function (b) { b.classList.toggle('on', b.getAttribute('data-t') === tab) })
    var ids = readList(tab)
    if (!ids.length) { listEl.innerHTML = '<div class="empty">' + (tab === 'arch' ? 'No archived chats.' : 'No saved chats yet.') + '</div>'; return }
    listEl.innerHTML = '<div class="empty">Loading\u2026</div>'
    call('widget.history', { ids: ids }).then(function (r) {
      listEl.innerHTML = ''
      if (!r.chats.length) { listEl.innerHTML = '<div class="empty">No saved chats yet.</div>'; return }
      r.chats.forEach(function (c) {
        var it = document.createElement('div'); it.className = 'it'
        it.innerHTML = '<div class="tt"><div class="t1"></div><div class="t2"></div></div><button class="ib a"></button><button class="ib d" title="Delete from this list">\u00d7</button>'
        it.querySelector('.t1').textContent = c.title
        it.querySelector('.t2').textContent = when(c.last_message_at)
        it.querySelector('.a').textContent = tab === 'arch' ? 'Unarchive' : 'Archive'
        it.onclick = function () { openChat(c.id) }
        it.querySelector('.a').onclick = function (e) {
          e.stopPropagation()
          var from = tab, to = tab === 'arch' ? 'hist' : 'arch'
          writeList(from, readList(from).filter(function (x) { return x !== c.id }))
          var l = readList(to).filter(function (x) { return x !== c.id }); l.unshift(c.id); writeList(to, l)
          renderHist()
        }
        it.querySelector('.d').onclick = function (e) {
          e.stopPropagation()
          writeList(tab, readList(tab).filter(function (x) { return x !== c.id }))
          if (c.id === convId) newChat()
          renderHist()
        }
        listEl.appendChild(it)
      })
    }).catch(function () { listEl.innerHTML = '<div class="empty">Couldn\u2019t load your chats. Try again.</div>' })
  }
  function openChat(id) {
    closeHist(); stopPoll(); hideRate(); typing(false)
    convId = id; lastId = 0; shown = {}; body.innerHTML = ''
    store.set('conv:' + visitor, id); touch()
    call('widget.poll', { conversation_id: id, after_id: 0 }).then(function (r) { show(r.messages); setStatus(r.status) }).catch(function () { newChat() })
  }
  $('.hbtn').onclick = function () { if (histEl.classList.contains('open')) closeHist(); else { tab = 'hist'; histEl.style.top = $('.head').offsetHeight + 'px'; histEl.classList.add('open'); renderHist() } }
  $('.hclose').onclick = closeHist
  Array.prototype.forEach.call(root.querySelectorAll('.tabs button'), function (b) { b.onclick = function () { tab = b.getAttribute('data-t'); renderHist() } })
  swEl.onclick = function (e) {
    e.preventDefault()
    // Off hides the history button and stops saving new chats; turning it back on brings the saved ones back.
    store.set('save:' + visitor, saving() ? null : '1')
    applyHistMode()
  }
  setInterval(function () { if (convId && !sending && expired()) newChat() }, 60000)
  window.SupportAI = {
    // Call after your user signs in (or with no id after they sign out) so each user sees only their own chat.
    identify: function (id, name, type) {
      var next = id ? 'u_' + String(id).slice(0, 90) : anon
      userName = name || ''
      userType = type ? String(type).slice(0, 40) : ''
      if (next === visitor) return
      visitor = next; closeHist(); applyHistMode(); restore()
    },
    open: function () { open() },
    // Opens the chat and asks this question for the visitor (used by Visitor Pulse's "Something else").
    ask: function (text) {
      open()
      if (!text) return
      setTimeout(function () { if (sending) return; input.value = String(text).slice(0, 1000); send() }, 350)
    },
  }
  function upgrade(v) {
    if (!script.src || script.src.indexOf('v=' + v) !== -1) return false
    var s2 = document.createElement('script')
    Array.prototype.forEach.call(script.attributes, function (a) { if (a.name !== 'src') s2.setAttribute(a.name, a.value) })
    s2.src = script.src.split('?')[0] + '?v=' + v
    stopPoll(); host.remove(); window.__supportAI = false
    document.head.appendChild(s2)
    return true
  }
  call('widget.config').then(function (c) {
    if (c.widget_version > VERSION && upgrade(c.widget_version)) return
    cfg = c; applyCfg(); applyPlacement(c.placement)
    histMode = c.history_mode || 'off'; applyHistMode()
    store.set('conv', null); store.set('contact', null)
    restore()
  }).catch(function () { host.remove() })
})()
