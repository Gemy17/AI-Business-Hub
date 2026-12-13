/*! Visitor Pulse pop-up, by AI Business Hub.
 * Add to any website with one tag:
 *   <script src="https://cdn.jsdelivr.net/gh/Gemy17/AI-Business-Hub@main/widget/visitor-pulse.js?v=5" data-site="YOUR_SITE_KEY" async></script>
 * It asks visitors what they're looking for, sends them to the right page or explains what's there,
 * and records the answer for the business's Visitor Pulse dashboard. No AI is used.
 * Optional extras the owner switches on: a few follow-up questions, filling those answers into the
 * page's form, asking for a name and phone number, and passing "Something else" to Support AI.
 * Show it again on any page by adding ?pulse=show to the address, or call window.VisitorPulse.open().
 */
(function () {
  if (window.__visitorPulse) return
  window.__visitorPulse = true
  // Browsers keep a copy of this file for days. The server says which version is current, and an
  // older copy swaps itself for the new one. Bump this together with SCRIPT_VERSION in the server.
  var VERSION = 5
  var DEFAULT_API = 'https://jclxybujlsmbaevxpdim.supabase.co/functions/v1/pulse'
  var script = document.currentScript || document.querySelector('script[data-site][src*="visitor-pulse"]')
  // The Hub's "real website" preview runs this code straight into the page, without a script tag.
  if (!script && window.__vpPreview) script = { src: '', getAttribute: function (n) { return n === 'data-preview' ? '1' : null } }
  if (!script) return
  var KEY = script.getAttribute('data-site')
  var API = script.getAttribute('data-api') || DEFAULT_API
  // The Hub's preview: shows straight away, records nothing, and takes its settings from the page.
  var PREVIEW = script.getAttribute('data-preview') === '1'
  if (!KEY && !PREVIEW) return
  // In the Hub's real-website preview, choices really go to their pages so the owner sees the whole visit.
  var LIVE = PREVIEW && !!(window.__vpPreview || {}).live
  function nav(url) { return PREVIEW && !LIVE ? null : url }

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

  // Line icons for the choices (from Lucide, ISC licence).
  var ICONS = {work:"<path d='M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16'/><rect width='20' height='14' x='2' y='6' rx='2'/>",post:"<rect width='8' height='4' x='8' y='2' rx='1' ry='1'/><path d='M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2'/><path d='M12 11h4'/><path d='M12 16h4'/><path d='M8 11h.01'/><path d='M8 16h.01'/>",parent:"<path d='M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2'/><circle cx='9' cy='7' r='4'/><path d='M22 21v-2a4 4 0 0 0-3-3.87'/><path d='M16 3.13a4 4 0 0 1 0 7.75'/>",look:"<path d='M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0'/><circle cx='12' cy='12' r='3'/>",home:"<path d='M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8'/><path d='M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'/>",key:"<path d='m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4'/><path d='m21 2-9.6 9.6'/><circle cx='7.5' cy='15.5' r='5.5'/>",chart:"<polyline points='22 7 13.5 15.5 8.5 10.5 2 17'/><polyline points='16 7 22 7 22 13'/>",doc:"<path d='M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z'/><path d='M14 2v4a2 2 0 0 0 2 2h4'/><path d='M10 9H8'/><path d='M16 13H8'/><path d='M16 17H8'/>",calendar:"<path d='M8 2v4'/><path d='M16 2v4'/><rect width='18' height='18' x='3' y='4' rx='2'/><path d='M3 10h18'/>",gallery:"<path d='M18 22H4a2 2 0 0 1-2-2V6'/><path d='m22 13-1.296-1.296a2.41 2.41 0 0 0-3.408 0L11 18'/><circle cx='12' cy='8' r='2'/><rect width='16' height='16' x='6' y='2' rx='2'/>",tag:"<path d='M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z'/><circle cx='7.5' cy='7.5' r='.5' fill='currentColor'/>",shop:"<path d='M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z'/><path d='M3 6h18'/><path d='M16 10a4 4 0 0 1-8 0'/>",food:"<path d='M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2'/><path d='M7 2v20'/><path d='M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7'/>",help:"<circle cx='12' cy='12' r='10'/><path d='m4.93 4.93 4.24 4.24'/><path d='m14.83 9.17 4.24-4.24'/><path d='m14.83 14.83 4.24 4.24'/><path d='m9.17 14.83-4.24 4.24'/><circle cx='12' cy='12' r='4'/>",mail:"<rect width='20' height='16' x='2' y='4' rx='2'/><path d='m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7'/>",info:"<circle cx='12' cy='12' r='10'/><path d='M12 16v-4'/><path d='M12 8h.01'/>",star:"<path d='M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z'/>",search:"<circle cx='11' cy='11' r='8'/><path d='m21 21-4.3-4.3'/>",chat:"<path d='M7.9 20A9 9 0 1 0 4 16.1L2 22Z'/>",tools:"<path d='m15 12-8.373 8.373a1 1 0 1 1-3-3L12 9'/><path d='m18 15 4-4'/><path d='m21.5 11.5-1.914-1.914A2 2 0 0 1 19 8.172V7l-2.26-2.26a6 6 0 0 0-4.202-1.756L9 2.96l.92.82A6.18 6.18 0 0 1 12 8.4V10l2 2h1.172a2 2 0 0 1 1.414.586L18.5 14.5'/>",learn:"<path d='M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z'/><path d='M22 10v6'/><path d='M6 12.5V16a6 3 0 0 0 12 0v-3.5'/>",heart:"<path d='M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z'/>",pin:"<path d='M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0'/><circle cx='12' cy='10' r='3'/>",phone:"<path d='M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z'/>",sparkle:"<path d='M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z'/><path d='M20 3v4'/><path d='M22 5h-4'/><path d='M4 17v2'/><path d='M5 18H3'/>"}
  function svg(name, size) {
    var inner = ICONS[name] || ICONS.sparkle
    return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + '</svg>'
  }
  var CHEVRON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>'
  var ARROW = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>'
  var CLOSE = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>'
  var CHECK = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>'

  function rgba(hex, a) {
    var m = /^#?([\da-f]{6})$/i.exec(hex || '')
    if (!m) return 'rgba(0,0,0,' + a + ')'
    var n = parseInt(m[1], 16)
    return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'
  }

  var host = null, root = null, card = null, cfg = null, st = null, closing = false, lastFocus = null

  function css() {
    var r = Math.max(0, Math.min(24, Number(st.radius) || 0))
    var cr = Math.max(8, Math.min(28, r + 6)), br = Math.max(6, Math.min(18, r))
    var body = fam(st.font, BASE_FONT), head = fam(st.head_font || st.font, BASE_FONT)
    var ease = 'cubic-bezier(.16,1,.3,1)'
    // Text on the logo band: white on dark or colourful bands, dark on light ones.
    var bm = /^#?([\da-f]{6})$/i.exec(st.logo_bg || ''), bn = bm ? parseInt(bm[1], 16) : 0
    var bandInk = bm && (0.299 * (bn >> 16) + 0.587 * ((bn >> 8) & 255) + 0.114 * (bn & 255)) / 255 > 0.72 ? st.ink : '#FFFFFF'
    return ':host{all:initial}*{box-sizing:border-box;margin:0;padding:0;font-family:' + body + ';-webkit-font-smoothing:antialiased}' +
      '.wrap{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;padding:20px}' +
      '.dim{position:absolute;inset:0;background:rgba(15,18,24,.48);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);opacity:0;transition:opacity .35s ease}' +
      '.wrap.in .dim{opacity:1}' +
      '.card{position:relative;width:680px;max-width:100%;max-height:calc(100vh - 40px);overflow:auto;background:' + st.bg + ';color:' + st.ink + ';border-radius:' + cr + 'px;padding:36px 40px 28px;box-shadow:0 30px 80px rgba(0,0,0,.28),0 4px 14px rgba(0,0,0,.08);opacity:0;transform:translateY(16px) scale(.96);transition:opacity .4s ' + ease + ',transform .5s ' + ease + '}' +
      '.wrap.in .card{opacity:1;transform:none}' +
      '.x{position:absolute;z-index:2;top:14px;right:14px;width:40px;height:40px;border:0;border-radius:50%;background:transparent;color:' + st.muted + ';cursor:pointer;display:grid;place-items:center;transition:background .2s,color .2s,transform .2s}' +
      '.x:hover{background:' + rgba(st.ink, .06) + ';color:' + st.ink + ';transform:rotate(90deg)}' +
      '.x:focus-visible,.opt:focus-visible,.link:focus-visible,.btn:focus-visible{outline:3px solid ' + rgba(st.accent, .45) + ';outline-offset:2px}' +
      '.brand{display:flex;justify-content:center;margin-bottom:14px}' +
      '.brand.band{margin:-36px -40px 26px;padding:20px 56px;background:' + (st.logo_bg || 'transparent') + '}' +
      '.band .name{color:' + bandInk + '}' +
      '.card.has-band .x{color:' + bandInk + ';opacity:.9}.card.has-band .x:hover{background:rgba(255,255,255,.18);color:' + bandInk + '}' +
      '@media (max-width:560px){.brand.band{margin:-28px -20px 20px;padding:18px 48px}}' +
      '.logo{display:block;width:min(72%,460px);height:auto;max-height:120px;object-fit:contain}' +
      '.name{font-family:' + head + ';font-size:20px;font-weight:700;letter-spacing:-.01em;color:' + st.ink + '}' +
      '.view{animation:vin .45s ' + ease + ' both}' +
      '@keyframes vin{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}' +
      'h2{font-family:' + head + ';font-size:34px;line-height:1.15;font-weight:700;letter-spacing:-.02em;text-align:center;text-wrap:balance;color:' + st.ink + '}' +
      '.sub{margin:10px auto 0;max-width:500px;font-size:16.5px;line-height:1.5;text-align:center;text-wrap:balance;color:' + st.muted + '}' +
      '.grid{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:28px}' +
      '.opt{display:flex;align-items:center;gap:14px;width:100%;min-height:78px;padding:16px 16px 16px 18px;background:' + st.bg + ';color:' + st.ink + ';border:1px solid ' + rgba(st.ink, .13) + ';border-radius:' + br + 'px;text-align:left;cursor:pointer;box-shadow:0 1px 2px rgba(0,0,0,.04);opacity:0;transform:translateY(10px);transition:opacity .45s ' + ease + ',transform .45s ' + ease + ',border-color .2s,box-shadow .25s,background .2s}' +
      '.opt.in{opacity:1;transform:none}' +
      '.opt:hover{border-color:' + st.accent + ';box-shadow:0 8px 24px ' + rgba(st.ink, .09) + ';transform:translateY(-2px)}' +
      '.opt:active{transform:translateY(0) scale(.99)}' +
      '.opt.wide{grid-column:1 / -1}' +
      '.ic{flex:none;width:46px;height:46px;border-radius:' + Math.max(10, br) + 'px;display:grid;place-items:center;background:' + rgba(st.accent, .1) + ';color:' + st.accent + ';transition:transform .3s ' + ease + '}' +
      '.opt:hover .ic{transform:scale(1.06)}' +
      '.tx{flex:1;min-width:0}' +
      '.tt{display:block;font-family:' + head + ';font-size:17px;font-weight:700;line-height:1.25;letter-spacing:-.01em}' +
      '.ts{display:block;margin-top:3px;font-size:14px;line-height:1.35;color:' + st.muted + '}' +
      '.ch{flex:none;color:' + st.muted + ';transition:transform .25s ' + ease + ',color .2s}' +
      '.opt:hover .ch{transform:translateX(3px);color:' + st.accent + '}' +
      '.foot{display:flex;align-items:center;gap:16px;margin-top:26px;text-align:center}' +
      '.foot:before,.foot:after{content:"";flex:1;height:1px;background:' + rgba(st.accent, .35) + '}' +
      '.fn{font-size:15px;line-height:1.5;color:' + st.ink + '}' +
      '.link{display:inline-flex;align-items:center;gap:6px;margin-top:2px;border:0;background:none;font-size:15px;font-weight:600;color:' + st.accent + ';text-decoration:underline;text-underline-offset:3px;cursor:pointer}' +
      '.link svg{transition:transform .2s}.link:hover svg{transform:translateX(3px)}' +
      '.big{display:flex;justify-content:center;margin-bottom:16px}' +
      '.badge{width:64px;height:64px;border-radius:50%;display:grid;place-items:center;background:' + rgba(st.accent, .12) + ';color:' + st.accent + ';animation:pop .5s cubic-bezier(.2,1.5,.4,1) both}' +
      '@keyframes pop{from{transform:scale(.4);opacity:0}to{transform:none;opacity:1}}' +
      '.msg{margin:12px auto 0;max-width:460px;text-wrap:balance;font-size:16.5px;line-height:1.55;text-align:center;color:' + st.muted + '}' +
      'textarea{display:block;width:100%;min-height:110px;margin-top:22px;resize:vertical;padding:14px 16px;border-radius:' + br + 'px;border:1px solid ' + rgba(st.ink, .18) + ';background:' + st.bg + ';color:' + st.ink + ';font-size:16px;line-height:1.45;outline:none;transition:border-color .2s,box-shadow .2s}' +
      'textarea:focus{border-color:' + st.accent + ';box-shadow:0 0 0 4px ' + rgba(st.accent, .14) + '}' +
      '.row{display:flex;justify-content:center;gap:10px;margin-top:24px;flex-wrap:wrap}' +
      '.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:48px;padding:0 24px;border-radius:' + Math.max(8, br) + 'px;font-size:15.5px;font-weight:600;cursor:pointer;transition:filter .2s,transform .2s,background .2s,opacity .2s}' +
      '.btn.main{border:0;background:' + st.accent + ';color:' + st.accent_ink + '}.btn.main:hover{filter:brightness(1.07);transform:translateY(-1px)}' +
      '.btn.main:disabled{opacity:.45;cursor:default;transform:none;filter:none}' +
      '.btn.alt{border:1px solid ' + rgba(st.ink, .15) + ';background:transparent;color:' + st.ink + '}.btn.alt:hover{background:' + rgba(st.ink, .05) + '}' +
      '.bar{height:3px;margin:22px auto 0;max-width:180px;border-radius:3px;background:' + rgba(st.accent, .15) + ';overflow:hidden}' +
      '.bar i{display:block;height:100%;width:0;background:' + st.accent + ';animation:fill 1.1s ease forwards}@keyframes fill{to{width:100%}}' +
      '.step{margin-top:8px;text-align:center;font-size:13px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:' + st.muted + '}' +
      '.pills{display:flex;flex-wrap:wrap;justify-content:center;gap:10px;margin-top:24px}' +
      '.pill{min-height:46px;padding:0 20px;border-radius:999px;border:1px solid ' + rgba(st.ink, .15) + ';background:' + st.bg + ';color:' + st.ink + ';font-size:15.5px;font-weight:600;cursor:pointer;opacity:0;transform:translateY(8px);transition:opacity .4s ' + ease + ',transform .4s ' + ease + ',border-color .2s,background .2s,color .2s}' +
      '.pill.in{opacity:1;transform:none}.pill:hover{border-color:' + st.accent + ';background:' + rgba(st.accent, .08) + ';transform:translateY(-1px)}' +
      '.pill:focus-visible{outline:3px solid ' + rgba(st.accent, .45) + ';outline-offset:2px}' +
      '.fields{display:grid;gap:12px;max-width:420px;margin:22px auto 0}' +
      'input{display:block;width:100%;height:50px;padding:0 16px;border-radius:' + br + 'px;border:1px solid ' + rgba(st.ink, .18) + ';background:' + st.bg + ';color:' + st.ink + ';font-size:16px;outline:none;transition:border-color .2s,box-shadow .2s}' +
      'input:focus{border-color:' + st.accent + ';box-shadow:0 0 0 4px ' + rgba(st.accent, .14) + '}' +
      '.skip{display:block;margin:16px auto 0;border:0;background:none;font-size:14.5px;color:' + st.muted + ';text-decoration:underline;text-underline-offset:3px;cursor:pointer}' +
      '.fine{margin-top:12px;text-align:center;font-size:12.5px;color:' + st.muted + '}' +
      '@media (max-width:560px){.card{padding:28px 20px 20px}h2{font-size:26px}.sub{font-size:15px}.grid{grid-template-columns:1fr;gap:10px;margin-top:22px}.opt{min-height:66px;padding:12px 14px}.ic{width:40px;height:40px}.foot:before,.foot:after{display:none}}' +
      '@media (prefers-reduced-motion:reduce){.dim,.card,.opt,.ic,.ch{transition:none!important}.view,.badge,.bar i{animation:none!important}.pill{transition:none!important}.bar i{width:100%}}'
  }

  function build() {
    if (host) host.remove()
    lastFocus = document.activeElement
    host = document.createElement('div')
    host.setAttribute('data-visitor-pulse', '')
    host.style.cssText = 'position:fixed;inset:0;z-index:2147482999;'
    root = host.attachShadow ? host.attachShadow({ mode: 'open' }) : host
    root.innerHTML = '<style>' + css() + '</style>' +
      '<div class="wrap"><div class="dim"></div>' +
      '<div class="card' + (st.logo_bg ? ' has-band' : '') + '" role="dialog" aria-modal="true" aria-labelledby="vp-h">' +
      '<button class="x" aria-label="Close">' + CLOSE + '</button>' +
      '<div class="brand' + (st.logo_bg ? ' band' : '') + '">' + (st.logo ? '<img class="logo" alt="" src="' + esc(st.logo) + '">' : (st.name ? '<span class="name"></span>' : '')) + '</div>' +
      '<div class="body"></div></div></div>'
    document.body.appendChild(host)
    card = root.querySelector('.card')
    if (!st.logo && st.name) root.querySelector('.name').textContent = st.name
    if (!st.logo && !st.name) root.querySelector('.brand').style.display = 'none'
    root.querySelector('.x').onclick = function () { close(true) }
    root.querySelector('.dim').onclick = function () { close(true) }
    root.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(true) })
    ask(true)
    var wrap = root.querySelector('.wrap')
    requestAnimationFrame(function () { requestAnimationFrame(function () { wrap.classList.add('in') }) })
  }

  function view(html) {
    var b = root.querySelector('.body')
    b.innerHTML = '<div class="view">' + html + '</div>'
    return b.firstChild
  }

  function ask(first) {
    var v = view('<h2 id="vp-h"></h2><p class="sub"></p><div class="grid"></div>' +
      (cfg.other !== false ? '<div class="foot"><div><p class="fn"></p><button class="link"><span></span>' + ARROW + '</button></div></div>' : ''))
    v.querySelector('h2').textContent = cfg.question || 'How can we help you today?'
    var sub = v.querySelector('.sub')
    if (cfg.greeting) sub.textContent = cfg.greeting; else sub.remove()
    var grid = v.querySelector('.grid')
    var choices = cfg.choices || []
    choices.forEach(function (c, i) {
      var el = document.createElement('button')
      el.className = 'opt' + (choices.length % 2 === 1 && i === choices.length - 1 ? ' wide' : '')
      el.innerHTML = '<span class="ic">' + svg(c.icon, 24) + '</span><span class="tx"><span class="tt"></span><span class="ts"></span></span><span class="ch">' + CHEVRON + '</span>'
      el.querySelector('.tt').textContent = c.label
      if (c.sub) el.querySelector('.ts').textContent = c.sub; else el.querySelector('.ts').remove()
      el.onclick = function () { pick(c) }
      grid.appendChild(el)
      setTimeout(function () { el.classList.add('in') }, (first ? 160 : 40) + i * 60)
    })
    if (cfg.other !== false) {
      v.querySelector('.fn').textContent = cfg.other_note || 'Not sure? Tell us what you are looking for.'
      v.querySelector('.link span').textContent = cfg.other_label || 'Something else'
      v.querySelector('.link').onclick = other
    }
    if (first) setTimeout(function () { var f = grid.querySelector('.opt'); if (f && !PREVIEW) try { f.focus({ preventScroll: true }) } catch (e) {} }, 500)
  }

  function samePage(url) {
    try { var u = new URL(url, location.href); return u.host === location.host && u.pathname.replace(/\/$/, '') === location.pathname.replace(/\/$/, '') } catch (e) { return true }
  }

  function header(icon, title, text) {
    var v = view('<div class="big"><span class="badge">' + icon + '</span></div><h2 id="vp-h"></h2>' + (text ? '<p class="msg"></p>' : ''))
    v.querySelector('h2').textContent = title
    if (text) v.querySelector('.msg').textContent = text
    return v
  }

  function on(name) { var f = cfg.features || {}; return name === 'autofill' || name === 'leads' ? f[name] === true : f[name] !== false }

  // After a choice: a few short follow-up questions (if the owner added any), then what to do next
  // (e.g. "Sign up now as a Junior to get your first job") with one button that shows them where to go,
  // an optional "leave your details" step, and a quick thank-you before it closes.
  function pick(c) {
    event('answered', { choice_id: c.id })
    var qs = on('questions') ? (c.questions || []).filter(function (q) { return q && q.label }) : []
    var answers = {}
    function next(i) {
      if (i >= qs.length) {
        if (Object.keys(answers).length) event('details', { choice_id: c.id, answers: answers })
        return finish(c, answers)
      }
      question(qs[i], i, qs.length, function (val) { if (val) answers[qs[i].id] = val; next(i + 1) }, i === 0 ? function () { ask(false) } : function () { next(i - 1) })
    }
    next(0)
  }

  function question(q, i, n, done, back) {
    var v = view('<p class="step"></p><h2 id="vp-h" style="margin-top:6px"></h2>' + (q.kind === 'text' ? '<div class="fields"><input type="text" maxlength="100"></div><div class="row"><button class="btn alt">Back</button><button class="btn main" disabled>Next</button></div>' : '<div class="pills"></div><div class="row"><button class="btn alt">Back</button></div>') + '<button class="skip">Skip</button>')
    v.querySelector('.step').textContent = n > 1 ? (i + 1) + ' of ' + n : ''
    v.querySelector('h2').textContent = q.label
    v.querySelector('.alt').onclick = back
    v.querySelector('.skip').onclick = function () { done('') }
    if (q.kind === 'text') {
      var inp = v.querySelector('input'), go = v.querySelector('.main')
      inp.setAttribute('aria-label', q.label)
      inp.oninput = function () { go.disabled = !inp.value.trim() }
      inp.onkeydown = function (e) { if (e.key === 'Enter' && inp.value.trim()) done(inp.value.trim()) }
      go.onclick = function () { done(inp.value.trim()) }
      setTimeout(function () { try { inp.focus({ preventScroll: true }) } catch (e) {} }, 80)
    } else {
      var box = v.querySelector('.pills')
      ;(q.options || []).forEach(function (o, k) {
        var b = document.createElement('button'); b.className = 'pill'; b.textContent = o
        b.onclick = function () { done(o) }
        box.appendChild(b)
        setTimeout(function () { b.classList.add('in') }, 60 + k * 45)
      })
    }
  }

  function finish(c, answers) {
    var goTo = c.url && !samePage(c.url) ? c.url : ''
    var after = function (url) {
      if (url) remember(c, answers, url)
      if (on('leads') && c.lead) return details(c, answers, url)
      thanks(nav(url))
    }
    if (c.action === 'go' && goTo && !(on('leads') && c.lead)) {
      var v = header(svg(c.icon, 28), c.label, c.message || 'Taking you there now...')
      v.insertAdjacentHTML('beforeend', '<div class="bar"><i></i></div>')
      setTimeout(function () { after(goTo) }, 1000)
      return
    }
    var v2 = header(svg(c.icon, 28), c.label, c.message || '')
    var row = document.createElement('div'); row.className = 'row'
    if (goTo) {
      var g = document.createElement('button'); g.className = 'btn main'
      g.innerHTML = '<span></span>' + ARROW
      g.firstChild.textContent = c.button || 'Take me there'
      g.onclick = function () { after(goTo) }
      row.appendChild(g)
    }
    var done = document.createElement('button'); done.className = goTo ? 'btn alt' : 'btn main'; done.textContent = goTo ? 'Not now' : 'Got it'
    done.onclick = function () { after(null) }
    row.appendChild(done)
    v2.appendChild(row)
  }

  // "Leave your details": a name and a phone number or email, so the business can get back to them.
  function details(c, answers, goTo) {
    var v = view('<h2 id="vp-h"></h2><p class="sub"></p><div class="fields"><input type="text" autocomplete="name" maxlength="80"><input type="text" autocomplete="tel" maxlength="120"></div><div class="row"><button class="btn main" disabled>Send</button></div><button class="skip">No thanks</button>')
    v.querySelector('h2').textContent = 'Want us to get in touch?'
    v.querySelector('.sub').textContent = cfg.lead_note || 'Leave your name and number and we\u2019ll get back to you soon.'
    var ins = v.querySelectorAll('input'), send = v.querySelector('.main')
    ins[0].placeholder = 'Your name'; ins[0].setAttribute('aria-label', 'Your name')
    ins[1].placeholder = 'Phone or email'; ins[1].setAttribute('aria-label', 'Phone or email')
    var ok = function () { var x = ins[1].value.trim(); return /@.+\./.test(x) || x.replace(/\D/g, '').length >= 8 }
    ins[0].oninput = ins[1].oninput = function () { send.disabled = !ok() }
    send.onclick = function () {
      event('lead', { choice_id: c.id, answers: answers, name: ins[0].value.trim(), contact: ins[1].value.trim() })
      thanks(nav(goTo))
    }
    v.querySelector('.skip').onclick = function () { thanks(nav(goTo)) }
    setTimeout(function () { try { ins[0].focus({ preventScroll: true }) } catch (e) {} }, 80)
  }

  // Remember where we sent them, so the next page can count the visit and (if switched on) fill in their answers.
  function remember(c, answers, url) {
    if (PREVIEW) return
    event('went', { choice_id: c.id })
    var fill = {}
    if (on('autofill')) (c.questions || []).forEach(function (q) { if (answers[q.id]) fill[q.id] = { label: q.label, field: q.field || '', value: answers[q.id] } })
    store.set('went', JSON.stringify({ id: c.id, url: url, at: Date.now(), fill: fill }))
  }

  function other() {
    var v = view('<h2 id="vp-h"></h2><textarea maxlength="300"></textarea><div class="row"><button class="btn alt">Back</button><button class="btn main" disabled>Send</button></div>')
    v.querySelector('h2').textContent = cfg.other_prompt || 'What are you looking for?'
    var ta = v.querySelector('textarea'), send = v.querySelector('.main')
    ta.setAttribute('aria-label', cfg.other_prompt || 'What are you looking for?')
    ta.oninput = function () { send.disabled = !ta.value.trim() }
    setTimeout(function () { try { ta.focus({ preventScroll: true }) } catch (e) {} }, 80)
    v.querySelector('.alt').onclick = function () { ask(false) }
    send.onclick = function () {
      var text = ta.value.trim()
      event('answered', { choice_id: 'other', other: text })
      // Support AI on the same site can answer it straight away, already knowing what they asked.
      var sa = window.SupportAI
      if (!PREVIEW && on('handoff') && sa && (sa.ask || sa.open)) {
        event('handoff', { choice_id: 'other' })
        header(CHECK, cfg.thanks || 'Thanks for your answer!', 'Our helper will answer that for you now.')
        setTimeout(function () { close(false); setTimeout(function () { try { sa.ask ? sa.ask(text) : sa.open() } catch (e) {} }, 420) }, 1300)
        return
      }
      thanks(null)
    }
  }

  function thanks(goTo) {
    header(CHECK, cfg.thanks || 'Thanks for your answer!', '')
    if (goTo) { setTimeout(function () { location.href = goTo }, 900); return }
    setTimeout(function () { close(false) }, PREVIEW ? 2200 : 1800)
  }

  function close(byVisitor) {
    if (closing || !card) return
    closing = true
    if (byVisitor) event('closed')
    var wrap = root.querySelector('.wrap'); wrap.classList.remove('in')
    setTimeout(function () {
      if (host) host.remove(); host = null; card = null; closing = false
      try { if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true }) } catch (e) {}
      if (PREVIEW && !LIVE) setTimeout(open, 1400)
    }, 380)
  }

  function open() {
    if (!cfg || card) return
    build()
    store.set('seen', String(Date.now()))
    store.sset('seen', '1')
    event('shown')
  }

  function onThisPage(when) {
    var p = location.pathname
    // Front page only (the default): the site's home address.
    if ((when.pages || 'home') === 'home') return /^\/?(index\.(html?|php))?$/i.test(p)
    if (when.pages !== 'list' || !(when.paths || []).length) return true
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

  // On the page we sent them to: count the visit, notice when they take the next step there (a form sent or a
  // sign-up button pressed), and fill in their follow-up answers if the owner switched that on.
  function arrived(c) {
    var w = null
    try { w = JSON.parse(store.get('went') || 'null') } catch (e) {}
    if (!w || Date.now() - w.at > 30 * 60000) return
    var target = ''
    try { target = new URL(w.url, location.href).pathname.replace(/\/$/, '') } catch (e) {}
    if (target !== location.pathname.replace(/\/$/, '')) return
    store.set('went', JSON.stringify(Object.assign(w, { at: 0 })))
    call('widget.event', { kind: 'arrived', choice_id: w.id }).catch(function () {})
    var acted = false
    var act = function () { if (acted) return; acted = true; call('widget.event', { kind: 'acted', choice_id: w.id }).catch(function () {}) }
    document.addEventListener('submit', act, true)
    document.addEventListener('click', function (e) {
      var b = e.target && e.target.closest && e.target.closest('button, a, [role="button"], input[type="submit"]')
      if (b && /sign ?up|sign ?in|log ?in|register|join|get started|continue|submit|send|book|enquir|apply|request|create/i.test(b.textContent || b.value || '')) act()
    }, true)
    var f = (c.features || {}).autofill === true ? w.fill || {} : {}
    var keys = Object.keys(f)
    if (!keys.length) return
    var tries = 0
    var t = setInterval(function () {
      tries++
      keys = keys.filter(function (k) { return !fillOne(f[k]) })
      if (!keys.length || tries > 20) clearInterval(t)
    }, 500)
  }
  function words(x) { return String(x || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(' ').filter(function (w) { return w.length > 2 && !/^(the|what|your|you|are|for|and|which|how|many|much|looking|would|like)$/.test(w) }) }
  function fillOne(a) {
    var els = Array.prototype.slice.call(document.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=submit]), textarea, select'))
    var want = words(a.label), best = null, score = 0
    els.forEach(function (el) {
      if (el.value) return
      var lab = (el.labels && el.labels[0] ? el.labels[0].textContent : '') + ' ' + (el.getAttribute('aria-label') || '') + ' ' + (el.placeholder || '') + ' ' + (el.name || '') + ' ' + (el.id || '')
      var sc = a.field && (el.name === a.field || el.id === a.field) ? 100 : 0
      var have = words(lab)
      want.forEach(function (w) { if (have.some(function (h) { return h.indexOf(w) === 0 || w.indexOf(h) === 0 })) sc += 10 })
      if (sc > score) { score = sc; best = el }
    })
    if (!best || score < 10) return false
    if (best.tagName === 'SELECT') {
      var o = Array.prototype.find.call(best.options, function (x) { return x.text.toLowerCase().indexOf(a.value.toLowerCase()) !== -1 || a.value.toLowerCase().indexOf(x.text.toLowerCase()) !== -1 && x.text.trim() })
      if (!o) return false
      best.value = o.value
    } else {
      var proto = best.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
      var set = Object.getOwnPropertyDescriptor(proto, 'value').set
      set.call(best, a.value)
    }
    best.dispatchEvent(new Event('input', { bubbles: true }))
    best.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  }

  function start(c, s) {
    cfg = c || {}
    st = Object.assign({ accent: '#1F3A5F', accent_ink: '#FFFFFF', bg: '#FFFFFF', ink: '#14181F', muted: '#5B6270', radius: 12, font: '', head_font: '', logo: '', logo_bg: '', name: '' }, s || {})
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
    arrived(r.config)
    start(r.config, Object.assign({ name: r.business_name || '' }, r.style))
  }).catch(function () {})
})()
