// Shared sign-ins for every tool. No AI here, only code.
//
// The business tells us its website. We find the sign-in screen and work out
// what it asks for (email, password, a code sent by email, a PIN, or a
// "Continue with Google" button). Then we sign in as each type of user, one at
// a time, in a hidden browser. Each time the site asks for something we don't
// have, we stop and ask the owner. Codes are used once and never saved.
// Emails, passwords and PINs are encrypted with the computer's own key
// (Electron safeStorage) and never sent back to the app's screens.
//
// Each type of user gets its own browser session ('persist:tai-type-<name>'),
// the same one Tutorial AI's page reader, preview and picker use.
const { app, BrowserWindow, safeStorage, session } = require('electron')
const fs = require('node:fs')
const path = require('node:path')

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function chromeUA() {
  const v = process.versions.chrome || '130.0.0.0'
  const os = process.platform === 'win32' ? 'Windows NT 10.0; Win64; x64' : process.platform === 'darwin' ? 'Macintosh; Intel Mac OS X 10_15_7' : 'X11; Linux x86_64'
  return `Mozilla/5.0 (${os}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${v} Safari/537.36`
}
// Same naming as electron/tutorial.cjs, so both share one signed-in session per user type.
const partition = (key) => 'persist:tai-' + String(key || 'public').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)
function ses(key) {
  const s = session.fromPartition(partition(key))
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
const cleanKey = (k) => String(k || '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').slice(0, 60)

// ---------- encrypted secrets ----------
const FILE = () => path.join(app.getPath('userData'), 'shared-sign-ins.json')
function readAll() { try { return JSON.parse(fs.readFileSync(FILE(), 'utf8')) } catch { return {} } }
function writeAll(all) { fs.mkdirSync(path.dirname(FILE()), { recursive: true }); fs.writeFileSync(FILE(), JSON.stringify(all), { mode: 0o600 }) }
const canEncrypt = () => { try { return safeStorage.isEncryptionAvailable() } catch { return false } }
// If this computer can't encrypt, values are only kept in memory until the app closes. Never in plain text on disk.
const mem = new Map()
function getSecret(key) {
  const raw = readAll()[cleanKey(key)]
  let disk = {}
  if (raw && canEncrypt()) { try { disk = JSON.parse(safeStorage.decryptString(Buffer.from(raw, 'base64'))) } catch {} }
  return { ...disk, ...(mem.get(cleanKey(key)) || {}) }
}
function setSecret(key, patch) {
  if (!canEncrypt()) {
    const next = { ...(mem.get(cleanKey(key)) || {}), ...patch }
    for (const k of Object.keys(next)) if (!next[k]) delete next[k]
    mem.set(cleanKey(key), next)
    return false
  }
  mem.delete(cleanKey(key))
  const all = readAll()
  const next = { ...getSecret(key), ...patch }
  for (const k of Object.keys(next)) if (next[k] == null || next[k] === '') delete next[k]
  all[cleanKey(key)] = safeStorage.encryptString(JSON.stringify(next)).toString('base64')
  writeAll(all)
  return true
}
const mask = (email) => { const [u, d] = String(email || '').split('@'); if (!d) return ''; return (u.length <= 2 ? u[0] + '•' : u.slice(0, 2) + '•••') + '@' + d }
/** What the app may see: a hint of the email, and whether a password or PIN is saved. Never the values. */
function hints() {
  const out = {}
  for (const key of new Set([...Object.keys(readAll()), ...mem.keys()])) { const s = getSecret(key); out[key] = { email: mask(s.email), password: !!s.password, pin: !!s.pin } }
  return out
}
async function forget(key) {
  if (key) {
    const all = readAll(); delete all[cleanKey(key)]; writeAll(all); mem.delete(cleanKey(key))
    await ses(key).clearStorageData().catch(() => {})
    closeRun(key)
  } else {
    for (const k of Object.keys(readAll())) { await ses(k).clearStorageData().catch(() => {}); closeRun(k) }
    writeAll({}); mem.clear()
  }
  return true
}

// ---------- reading a sign-in screen ----------
// Runs inside the page. Says what the screen is asking for.
const LOOK = `(() => {
  // Inputs count even when see-through: many PIN and code boxes hide the real input under a drawn box.
  const vis = (e) => { if (!e) return false; const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false; const cs = getComputedStyle(e); return cs.visibility !== 'hidden' && cs.display !== 'none' }
  const clean = (s) => String(s || '').replace(/\\s+/g, ' ').trim()
  const lab = (el) => { let t = [el.name, el.id, el.placeholder, el.getAttribute('aria-label'), el.getAttribute('autocomplete')].join(' '); if (el.id) { const l = document.querySelector('label[for="' + CSS.escape(el.id) + '"]'); if (l) t += ' ' + l.innerText } const pl = el.closest('label'); if (pl) t += ' ' + pl.innerText; return t.toLowerCase() }
  const inputs = [...document.querySelectorAll('input, textarea')].filter((e) => vis(e) && !e.disabled && !e.readOnly && !/^(hidden|submit|button|checkbox|radio|file|image|reset|search|range|color)$/i.test(e.type))
  const text = clean(document.body ? document.body.innerText : '').slice(0, 4000)
  const low = text.toLowerCase()
  const isPass = (e) => e.type === 'password'
  const isOtp = (e) => /one-time-code/.test(e.autocomplete) || /\\b(otp|code|token|verif|totp|passcode|2fa|mfa)\\b|idvpin|totppin/.test(lab(e))
  const isPin = (e) => /\\bpin\\b/.test(lab(e)) && !/idvpin|totppin/.test(lab(e))
  const isEmail = (e) => e.type === 'email' || /e-?mail|user ?name|username|login|identifier|\\buser\\b|account/.test(lab(e))
  const singles = inputs.filter((e) => (e.maxLength > 0 && e.maxLength <= 2) || (e.getBoundingClientRect().width <= 72 && /numeric|tel|text|number/.test(e.inputMode || e.type)))
  const heading = clean((document.querySelector('h1, h2, [role=heading]') || {}).innerText).slice(0, 80)
  const creating = /\\b(create|set ?up|choose|new|confirm|again|re-?enter)\\b/i.test(heading)
  let kind = '', boxes = 1
  const pass = inputs.filter(isPass)
  if (singles.length >= 4 && singles.length <= 8) { kind = singles.some(isPin) || (/\\bpin\\b/.test(low) && !/\\bcode\\b/.test(low)) ? 'pin' : 'code'; boxes = singles.length }
  else if (inputs.some(isOtp)) kind = 'code'
  else if (pass.some(isPin) || inputs.some(isPin)) kind = 'pin'
  else if (pass.length) kind = 'password'
  else if (inputs.some(isEmail)) kind = 'email'
  else if (inputs.length === 1 && /(enter|type).{0,30}\\bcode\\b|code (has been|was|we) sent|sent (you )?a code|verification code/.test(low)) kind = 'code'
  else if (inputs.length === 1 && /(enter|type).{0,20}\\bpin\\b/.test(low)) kind = 'pin'
  const BTN = 'button, [role=button], a, input[type=submit], input[type=button]'
  const provs = []
  for (const b of document.querySelectorAll(BTN)) { if (!vis(b)) continue; const t = clean(b.innerText || b.value || b.getAttribute('aria-label')); const m = /(?:continue|sign ?in|log ?in|sign ?up)? ?with (google|apple|microsoft|facebook)/i.exec(t); if (m && !provs.includes(m[1].toLowerCase())) provs.push(m[1].toLowerCase()) }
  // A clear "Log in" button or link ("Login / Register", "Client login", "Sign in to your account"). "Account" alone also shows when signed in, so it's weaker.
  const LOGIN_WORDS = /^(log ?in|sign ?in|login|signin|member login|client login|customer login|members? area|client portal|portal login|log ?in\\s*\\/\\s*(sign ?up|register|join)|(sign ?up|register|join)\\s*\\/\\s*log ?in|sign ?in\\s*\\/\\s*(sign ?up|register|join)|(sign ?up|register)\\s*(\\/|or)\\s*sign ?in|(log|sign) ?in to (your )?account|already have an account\\??\\s*(log|sign) ?in)$/i
  const btnText = (b) => clean(b.innerText || b.value || b.getAttribute('aria-label'))
  const loginLink = [...document.querySelectorAll(BTN)].filter(vis).find((b) => LOGIN_WORDS.test(btnText(b)))
  const accountLink = !loginLink && [...document.querySelectorAll(BTN)].filter(vis).find((b) => /^(my account|account|get started|start now)$/i.test(btnText(b)))
  const logout = [...document.querySelectorAll(BTN)].some((b) => /^(log ?out|sign ?out|logout|signout)$/i.test(clean(b.innerText || b.getAttribute('aria-label'))))
  const alert = [...document.querySelectorAll('[role=alert], [aria-live=assertive], .error, .alert-danger, [class*=error i], [class*=invalid i]')].filter(vis).map((e) => clean(e.innerText)).find((t) => t.length > 3 && t.length < 200) || ''
  const blocked = /this browser or app may not be secure|couldn.t sign you in|unusual activity|are you a robot|verify you are human|captcha/i.test(low) || !!document.querySelector('iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="turnstile"]')
  const chooser = /choose an account|use another account/i.test(low)
  // Signed in with a link sent by email ("Check your email, we sent you a magic link"): nothing to type here.
  const linkSent = !inputs.some((e) => isOtp(e)) && /(check your (email|inbox)|we('ve| have)? (just )?(sent|emailed) (you )?(a|an|the) (magic |secure |sign.?in |log.?in |login |verification )?link|(magic|sign.?in|login|log.?in) link (has been|was) sent|click (on )?the link (in|we sent))/.test(low)
  // A sign-up form (not the sign-in): its own heading, or two password boxes (password + confirm).
  const signup = (/^(sign ?up|create (an |your )?account|register|join( us)?|get started)\\b/i.test(heading) || pass.length >= 2) && !/^(log ?in|sign ?in|welcome back)/i.test(heading)
  const toSignIn = signup && [...document.querySelectorAll(BTN + ', [role=tab]')].filter(vis).some((b) => /^(log ?in|sign ?in|already have an account\\??( (log|sign) ?in)?)$/i.test(btnText(b)))
  // In-between screens after signing in ("Stay signed in?", "Save a passkey", "Remember this device").
  const interstitial = !inputs.filter((e) => !/^(checkbox|radio)$/i.test(e.type)).length && /(stay signed in|save (a |your )?passkey|create a passkey|use a passkey|simplify (your )?sign.?in|save (your )?password|remember this (device|browser|computer)|trust this (device|browser|computer)|add (a )?(recovery|phone|backup)|keep me signed in|don.t show this again)/.test(low)
  const emailBox = inputs.some((e) => !isPass(e) && !isOtp(e) && isEmail(e) && !e.value)
  const phone = inputs.some((e) => e.type === 'tel' || /phone|mobile/.test(lab(e))) && !inputs.some((e) => e.type === 'email')
  if (!kind && phone) kind = 'email'
  return { url: location.href, host: location.hostname, textLen: text.length, kind, boxes, emailBox, heading, creating, providers: provs, hasLoginLink: !!loginLink, weakLogin: !!accountLink, logout, alert, blocked, chooser, linkSent, signup, toSignIn, interstitial, phone, inputs: inputs.length, title: document.title }
})()`

// Fills the box the screen asks for, then presses its button (or Enter).
const FILL = (kind, value, email) => `(async () => {
  const vis = (e) => { if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && getComputedStyle(e).visibility !== 'hidden' }
  const clean = (s) => String(s || '').replace(/\\s+/g, ' ').trim()
  const lab = (el) => { let t = [el.name, el.id, el.placeholder, el.getAttribute('aria-label'), el.getAttribute('autocomplete')].join(' '); if (el.id) { const l = document.querySelector('label[for="' + CSS.escape(el.id) + '"]'); if (l) t += ' ' + l.innerText } return t.toLowerCase() }
  const set = (el, v) => { el.focus(); const d = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value'); d && d.set ? d.set.call(el, v) : (el.value = v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })) }
  const kind = ${JSON.stringify(kind)}, value = ${JSON.stringify(String(value || ''))}
  const inputs = [...document.querySelectorAll('input, textarea')].filter((e) => vis(e) && !e.disabled && !e.readOnly && !/^(hidden|submit|button|checkbox|radio|file|image|reset|search|range|color)$/i.test(e.type))
  const singles = inputs.filter((e) => (e.maxLength > 0 && e.maxLength <= 2) || (e.getBoundingClientRect().width <= 72 && /numeric|tel|text|number/.test(e.inputMode || e.type)))
  let target
  if ((kind === 'code' || kind === 'pin') && singles.length >= 4 && singles.length <= 8) {
    const chars = value.replace(/\\s+/g, '').split('')
    singles.forEach((e, i) => set(e, chars[i] || ''))
    target = singles[singles.length - 1]
  } else {
    const pick = {
      email: (e) => e.type === 'email' || e.type === 'tel' || /e-?mail|user ?name|username|login|identifier|\\buser\\b|account|phone|mobile/.test(lab(e)),
      password: (e) => e.type === 'password',
      pin: (e) => /\\bpin\\b/.test(lab(e)) || e.type === 'password',
      code: (e) => /one-time-code/.test(e.autocomplete) || /otp|code|token|verif|totp|passcode|pin/.test(lab(e)),
    }[kind]
    target = inputs.find(pick) || (inputs.length === 1 ? inputs[0] : null)
    if (!target) return { ok: false }
    // Email and password on one screen: fill the email too.
    const mail = ${JSON.stringify(String(email || ''))}
    if (kind !== 'email' && mail) { const eb = inputs.find((e) => e !== target && e.type !== 'password' && (e.type === 'email' || /e-?mail|user ?name|username|login|identifier/.test(lab(e))) && !e.value); if (eb) set(eb, mail) }
    set(target, value)
  }
  await new Promise((r) => setTimeout(r, 350))
  const form = target.closest('form')
  const BTN = 'button, [role=button], input[type=submit]'
  const words = /^(next|continue|log ?in|sign ?in|submit|verify|confirm|done|go|send( me)? (a )?(code|link)|get (a )?code|enter|unlock)$/i
  const scope = [...(form || document).querySelectorAll(BTN)].filter((b) => vis(b) && !b.disabled)
  const notProvider = (b) => !/with (google|apple|microsoft|facebook)/i.test(b.innerText || '')
  const btn = scope.find((b) => b.type === 'submit' && notProvider(b)) || scope.find((b) => words.test(clean(b.innerText || b.value)) && notProvider(b)) || [...document.querySelectorAll(BTN)].filter((b) => vis(b) && !b.disabled).find((b) => words.test(clean(b.innerText || b.value)))
  if (btn) btn.click()
  else if (form && form.requestSubmit) form.requestSubmit()
  else return { ok: true, enter: true }
  return { ok: true }
})()`

// Clicks "Log in" on a home page, or a "Continue with Google" button.
const CLICK = (what) => `(() => {
  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && getComputedStyle(e).visibility !== 'hidden' }
  const clean = (s) => String(s || '').replace(/\\s+/g, ' ').trim()
  const re = ${what === 'login' ? "/^(log ?in|sign ?in|login|signin|member login|client login|customer login|members? area|client portal|portal login|log ?in\\s*\\/\\s*(sign ?up|register|join)|(sign ?up|register|join)\\s*\\/\\s*log ?in|sign ?in\\s*\\/\\s*(sign ?up|register|join)|(sign ?up|register)\\s*(\\/|or)\\s*sign ?in|(log|sign) ?in to (your )?account|already have an account\\??\\s*(log|sign) ?in)$/i"
    : what === 'account' ? '/^(my account|account|get started|start now)$/i'
    : what === 'signin-tab' ? '/^(log ?in|sign ?in|already have an account\\??( (log|sign) ?in)?)$/i'
    : what === 'later' ? '/^(yes|no|not now|skip|skip for now|maybe later|remind me later|continue|ok|okay|done|no,? thanks|cancel)$/i'
    : `new RegExp('with ' + ${JSON.stringify(what)}, 'i')`}
  const list = [...document.querySelectorAll('button, [role=button], [role=tab], a, input[type=submit], input[type=button]')].filter(vis)
  // "Stay signed in?" is answered Yes (it keeps the test account signed in); other in-between screens are skipped.
  const b = ${what === 'later' ? "list.find((e) => /^(yes)$/i.test(clean(e.innerText || e.value)) && /stay signed in|keep me signed in/i.test(document.body.innerText)) || list.find((e) => /^(not now|skip|skip for now|maybe later|remind me later|no,? thanks|cancel)$/i.test(clean(e.innerText || e.value))) || list.find((e) => re.test(clean(e.innerText || e.value || e.getAttribute('aria-label'))))" : "list.find((e) => re.test(clean(e.innerText || e.value || e.getAttribute('aria-label'))))"}
  if (!b) return false
  b.click(); return true
})()`

// A bar at the top of a window the owner finishes by hand.
const BAR = (text) => `(() => {
  if (document.getElementById('__abh_bar')) return
  const b = document.createElement('div'); b.id = '__abh_bar'
  b.style.cssText = 'position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:2147483646;display:flex;gap:12px;align-items:center;background:#111;color:#fff;font:600 14px system-ui,sans-serif;padding:8px 8px 8px 16px;border-radius:999px;box-shadow:0 10px 30px rgba(0,0,0,.35)'
  b.appendChild(document.createTextNode(${JSON.stringify(text)}))
  const k = document.createElement('button'); k.textContent = 'Done, I’m signed in'
  k.style.cssText = 'font:600 14px system-ui,sans-serif;border:0;border-radius:999px;padding:8px 16px;background:#FF6B1A;color:#fff;cursor:pointer'
  k.onclick = () => console.log('__ABH_DONE__')
  b.appendChild(k)
  document.documentElement.appendChild(b)
})()`

function waitLoad(wc, ms = 15000) {
  return new Promise((resolve) => {
    if (!wc.isLoading()) return resolve()
    const t = setTimeout(resolve, ms)
    wc.once('did-stop-loading', () => { clearTimeout(t); resolve() })
  })
}
async function settle(wc, ms = 2200) {
  await sleep(400)
  await waitLoad(wc)
  await sleep(ms)
}
// Runs code in the page, but never waits forever (a page that never finishes loading would).
function run(wc, code, ms = 8000) {
  return Promise.race([wc.executeJavaScript(code), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))])
}
async function look(wc) {
  try { return await run(wc, LOOK) } catch { return null }
}
const LOGIN_PATH = /(log-?in|sign-?in|auth|welcome|account\/?$|register|sign-?up|session|sso|oauth)/i

// ---------- finding how the site signs people in ----------
async function findLogin(win, url) {
  const wc = win.webContents
  await win.loadURL(normUrl(url)).catch(() => {})
  await settle(wc)
  for (let hop = 0; hop < 3; hop++) {
    const s = await look(wc)
    if (!s) break
    if (s.kind || s.providers.length) return { screen: s, loginUrl: wc.getURL() }
    if (!s.hasLoginLink && !s.weakLogin) break
    await run(wc, CLICK(s.hasLoginLink ? 'login' : 'account')).catch(() => false)
    await settle(wc)
  }
  // Common addresses, if no button led there.
  const origin = new URL(normUrl(url)).origin
  for (const p of ['/login', '/signin', '/sign-in', '/auth', '/auth/login', '/auth/sign-in', '/account/login', '/log-in', '/my-account', '/user/login', '/users/sign_in', '/members/login', '/wp-login.php', '/app', '/dashboard', '/account']) {
    await win.loadURL(origin + p).catch(() => {})
    await settle(wc, 1500)
    const s = await look(wc)
    if (s && (s.kind || s.providers.length)) return { screen: s, loginUrl: wc.getURL() }
  }
  return { screen: null, loginUrl: '' }
}

/** Opens the site in a fresh hidden window and works out what its sign-in asks for. */
async function probe(url) {
  const key = 'probe'
  await ses(key).clearStorageData().catch(() => {})
  const win = new BrowserWindow({ show: false, width: 1200, height: 860, webPreferences: { session: ses(key), sandbox: true, contextIsolation: true } })
  win.webContents.setAudioMuted(true)
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  try {
    const { screen, loginUrl } = await findLogin(win, url)
    if (!screen) return { found: false, loginUrl: '', first: '', steps: [], providers: [], password: false }
    return {
      found: true,
      loginUrl,
      // What the first screen asks for. Later screens (password, code, PIN) are found while signing in.
      first: screen.kind || '',
      steps: screen.kind ? ((screen.kind === 'password' || screen.kind === 'pin') && screen.emailBox ? ['email', screen.kind] : [screen.kind]) : [],
      password: screen.kind === 'password' || false,
      providers: screen.providers,
    }
  } finally {
    if (!win.isDestroyed()) win.destroy()
    ses(key).clearStorageData().catch(() => {})
  }
}

// ---------- signing in, one type of user at a time ----------
// key -> { win (the main window), cur (the window in front: may be a Google pop-up), origin, loginUrl, tries, codeAsked, provider }
const { READ_FORM, FILL_FORM, SETUP_PATH, guess } = require('./siteSetup.cjs')
async function readForm(wc) { return run(wc, READ_FORM, 6000).catch(() => null) }
const formSig = (f) => f.path + '|' + f.heading + '|' + f.fields.map((x) => x.kind + ':' + x.label).join(',')
/** The site's own "finish setting up" screen, if this is one. Returns what to send the owner, or null. */
async function setupStep(key, r, wc) {
  const f = await readForm(wc)
  if (!f || !f.setup || f.pinLike) return null
  r.setupSteps = (r.setupSteps || 0) + 1
  if (r.setupSteps > 14) return showManual(r, 'Your site has a lot of setup screens for this account. Please finish them in the window that just opened.')
  if (f.payment) return showManual(r, 'Your site wants payment details to finish setting up this account. Please finish it yourself in the window that just opened.')
  const sig = formSig(f)
  const again = r.lastSetup === sig
  // Nothing to fill in (a welcome or "you're all set" screen): just move on.
  if (!f.fields.length && !again) {
    const res = await run(wc, FILL_FORM({}, true)).catch(() => ({ ok: true }))
    if (res && res.risky) return showManual(r, 'Your site wants this account to pay or subscribe before it can go on. Please finish it in the window that just opened.')
    if (res && res.enter) { wc.sendInputEvent({ type: 'keyDown', keyCode: 'Enter' }); wc.sendInputEvent({ type: 'keyUp', keyCode: 'Enter' }) }
    r.lastSetup = sig
    await sleep(1800)
    return 'again'
  }
  if (!f.fields.length) return showManual(r, 'I couldn’t get past this setup screen. Please finish it in the window that just opened.')
  r.form = guess(f, r.typeName)
  return { state: 'setup', heading: f.heading, intro: f.intro, url: f.url, fields: r.form.fields, error: again ? (f.errors || 'The site didn’t take those answers. Check them and try again.') : undefined }
}

const runs = new Map()
function closeRun(key) {
  const r = runs.get(cleanKey(key))
  if (!r) return
  runs.delete(cleanKey(key))
  for (const w of BrowserWindow.getAllWindows()) if (w.__abhKey === cleanKey(key) && !w.isDestroyed()) w.destroy()
}
function makeWin(key, show) {
  const win = new BrowserWindow({ show, width: 1100, height: 820, autoHideMenuBar: true, title: 'Signing in', webPreferences: { session: ses(key), sandbox: true, contextIsolation: true } })
  win.__abhKey = cleanKey(key)
  win.webContents.setAudioMuted(true)
  win.webContents.setWindowOpenHandler(() => ({ action: 'allow', overrideBrowserWindowOptions: { show: false, autoHideMenuBar: true, webPreferences: { session: ses(key), sandbox: true, contextIsolation: true } } }))
  win.webContents.on('did-create-window', (child) => {
    child.__abhKey = cleanKey(key)
    const r = runs.get(cleanKey(key)); if (r) r.cur = child
    child.on('closed', () => { const rr = runs.get(cleanKey(key)); if (rr && rr.cur === child) rr.cur = win })
  })
  return win
}

// Shared hosting addresses: two different apps on lovable.app aren't the same site.
const SHARED_HOST = /^(lovable\.app|lovableproject\.com|vercel\.app|netlify\.app|github\.io|web\.app|firebaseapp\.com|herokuapp\.com|onrender\.com|pages\.dev|workers\.dev|replit\.app|repl\.co|bolt\.host|base44\.app|zite\.app|fillout\.com|wixsite\.com|squarespace\.com|webflow\.io|bubbleapps\.io|glide\.page|softr\.app|framer\.app|framer\.website|myshopify\.com|wordpress\.com|blogspot\.com|carrd\.co|godaddysites\.com|square\.site|weebly\.com|azurewebsites\.net|amplifyapp\.com|fly\.dev|railway\.app)$/i
const siteOf = (host) => { const h = String(host).toLowerCase().replace(/^www\./, ''); const parts = h.split('.'); const two = parts.slice(-2).join('.'); if (SHARED_HOST.test(two)) return h; const cc = /^(com|net|org|edu|gov|co|asn|id)\.[a-z]{2}$/.test(two); return parts.slice(cc ? -3 : -2).join('.') }
/** Same website, counting its other parts (www.monee.com.au and app.monee.com.au). */
function sameSite(url, origin) { try { return siteOf(new URL(url).hostname) === siteOf(new URL(origin).hostname) } catch { return false } }

/** Is this user signed in? We're back on the site, no sign-in boxes, and not on a sign-in page. */
function looksSignedIn(s, origin, loginUrl) {
  if (!s) return false
  if (!sameSite(s.url, origin)) return false
  if (/\bpin\b|verify|otp|2fa|mfa|two-factor|passcode|magic-?link/i.test(new URL(s.url).pathname)) return false
  if (s.linkSent || s.interstitial) return false
  if (s.logout && !s.kind) return true
  if (s.kind || s.providers.length || s.hasLoginLink) return false
  const p = new URL(s.url).pathname
  if (LOGIN_PATH.test(p) && !(s.textLen > 300 && /welcome|account/i.test(p) && !/log-?in|sign-?in|auth|register|sign-?up/i.test(p))) return false
  // Many web apps keep the same address after signing in (the sign-in form at "/" turns into the app): count it once real words show.
  if (s.url.split('#')[0] === String(loginUrl).split('#')[0]) return s.textLen > 150 && !s.weakLogin
  return true
}

/** Watches a "signed in" page for a few seconds. Returns null if it stays signed in, or the new screen if it moved on (e.g. to a PIN). */
async function steady(wc, r) {
  let lastPath = '', same = 0
  for (let i = 0; i < 6; i++) {
    await sleep(1500)
    await waitLoad(wc, 8000)
    const s = await look(wc)
    if (!s) continue
    if (!looksSignedIn(s, r.origin, r.loginUrl)) return s
    const p = new URL(s.url).pathname
    if (p === lastPath && s.textLen > 30) { if (++same >= 1) return null } else same = 0
    lastPath = p
  }
  return null
}

const ASK = {
  email: 'What email (or username or phone number) does this account sign in with?',
  password: 'The site is asking for this account’s password.',
  code: 'The site is asking for a code. It’s usually sent to the account’s email or phone, or shown in an authenticator app. Type it here.',
  pin: 'The site is asking for this account’s PIN.',
  link: 'The site emailed this account a sign-in link. Open that email, copy the link (right-click the button, then Copy link) and paste it here.',
}

/**
 * Moves the sign-in on as far as it can. Returns one of:
 *  { state: 'done', url }                        signed in
 *  { state: 'need', need, message, error? }      waiting on the owner for an email, password, code or PIN
 *  { state: 'manual', message }                  this screen needs a person (e.g. a robot check)
 */
async function advance(key) {
  const r = runs.get(cleanKey(key))
  if (!r) throw new Error('Start signing in again')
  const secret = getSecret(key)
  for (let i = 0; i < 14; i++) {
    const w = r.cur && !r.cur.isDestroyed() ? r.cur : r.win
    if (w.isDestroyed()) throw new Error('The sign-in window closed. Try again.')
    const wc = w.webContents
    await settle(wc, 1200)
    let s = await look(wc)
    // The main window may have moved on while a pop-up closed itself.
    if (w !== r.win && (!s || r.cur.isDestroyed())) { r.cur = r.win; continue }
    if (looksSignedIn(s, r.origin, r.loginUrl)) {
      // Apps often show a loading screen first, then ask for one more thing (like a PIN). Make sure it stays signed in.
      const later = await steady(wc, r)
      if (later) { s = later } else {
        // Signed in. Has this account finished the site's own setup (pick a role, profile, terms)?
        const st = await setupStep(key, r, wc)
        if (st === 'again') continue
        if (st) return st
        closeRun(key)
        return { state: 'done', url: wc.getURL() }
      }
    }
    if (!s) { await sleep(1200); continue }
    if (s.blocked) return showManual(r, 'This sign-in wants a person to finish it (for example a robot check). Please finish it in the window that just opened.')
    if (s.chooser && !s.kind) {
      // Google's "Choose an account": pick ours, or "Use another account".
      const email = secret.email || ''
      const ok = await run(wc, `(() => { const want = ${JSON.stringify(email.toLowerCase())}; const els = [...document.querySelectorAll('[data-identifier], [data-email], li, div[role=link]')]; const m = els.find((e) => want && String(e.getAttribute('data-identifier') || e.getAttribute('data-email') || e.innerText || '').toLowerCase().includes(want)) || els.find((e) => /use another account/i.test(e.innerText)); if (!m) return false; m.click(); return true })()`).catch(() => false)
      if (!ok) return showManual(r, 'Please choose the account in the window that just opened.')
      continue
    }
    // The site emailed a sign-in link: the owner pastes it here, and we open it in this account's window.
    if (s.linkSent && !s.kind) {
      if (r.link) { const l = r.link; r.link = ''; await w.loadURL(l).catch(() => {}); continue }
      return { state: 'need', need: 'link', message: ASK.link }
    }
    // "Stay signed in?", "Save a passkey" and the like: answer them and carry on.
    if (s.interstitial && !s.kind && (r.tries.later || 0) < 3) {
      r.tries.later = (r.tries.later || 0) + 1
      await run(wc, CLICK('later')).catch(() => false)
      await sleep(1200)
      continue
    }
    // Landed on the sign-up form: switch to signing in (never make a new account by mistake).
    if (s.signup && s.toSignIn && (r.tries.tab || 0) < 2) {
      r.tries.tab = (r.tries.tab || 0) + 1
      await run(wc, CLICK('signin-tab')).catch(() => false)
      await sleep(1000)
      continue
    }
    // A setup screen that happens to have an email or name box isn't the sign-in.
    try {
      const pth = new URL(s.url).pathname
      if (new URL(s.url).origin === r.origin && SETUP_PATH.test(pth) && !LOGIN_PATH.test(pth) && s.kind !== 'pin' && s.kind !== 'code') {
        const st = await setupStep(key, r, wc)
        if (st === 'again') continue
        if (st) return st
      }
    } catch {}
    const kind = s.kind
    if (!kind) {
      // Only a "Continue with Google" style button here.
      if (s.providers.length && r.tries.provider < 2) {
        r.tries.provider++
        const prov = r.provider && s.providers.includes(r.provider) ? r.provider : s.providers[0]
        await run(wc, CLICK(prov)).catch(() => false)
        await sleep(1500)
        continue
      }
      if ((s.hasLoginLink || s.weakLogin) && r.tries.link < 2) { r.tries.link++; await run(wc, CLICK(s.hasLoginLink ? 'login' : 'account')).catch(() => false); continue }
      r.tries.blank = (r.tries.blank || 0) + 1
      if (r.tries.blank > 3) return showManual(r, 'I couldn’t tell what this screen wants. Please finish signing in in the window that just opened.')
      await sleep(1500)
      continue
    }
    // A box we can fill.
    let value = ''
    if (kind === 'email') value = secret.email
    if (kind === 'password') value = secret.password
    if (kind === 'pin') value = secret.pin
    if (kind === 'code') value = r.code || ''
    if ((kind === 'password' || kind === 'pin') && s.emailBox && !secret.email) return { state: 'need', need: 'email', message: ASK.email }
    const sig = kind + '|' + s.url.split('?')[0] + '|' + (s.heading || '')
    const tried = r.tries[sig] || 0
    if (!value || tried >= 1) {
      // Wrong last time (same screen again), or we don't have it yet: ask the owner.
      const wrong = tried >= 1 && !!value
      if (wrong && kind !== 'email' && kind !== 'code') setSecret(key, { [kind]: '' })
      if (kind === 'code') r.code = ''
      r.tries[sig] = 0
      return { state: 'need', need: kind, boxes: s.boxes, creating: kind === 'pin' && s.creating, message: kind === 'pin' && s.creating ? 'The site wants this account to make a PIN. Pick one and I’ll type it in (twice if it asks).' : ASK[kind], error: wrong ? (s.alert || `That ${kind === 'code' ? 'code' : kind} didn’t work. Please check it and try again.`) : (s.alert && i > 0 ? s.alert : undefined) }
    }
    r.tries[sig] = tried + 1
    if (kind === 'code') r.code = ''
    // If the page moves on while we type (many PIN and code boxes send themselves), that's fine.
    const res = await run(wc, FILL(kind, value, secret.email)).catch(() => ({ ok: true, moved: true }))
    if (!res || !res.ok) return showManual(r, 'I couldn’t type into this screen. Please finish signing in in the window that just opened.')
    if (res.enter) { wc.sendInputEvent({ type: 'keyDown', keyCode: 'Enter' }); wc.sendInputEvent({ type: 'char', keyCode: '\r' }); wc.sendInputEvent({ type: 'keyUp', keyCode: 'Enter' }) }
    await sleep(1800)
  }
  return showManual(r, 'This is taking longer than usual. Please finish signing in in the window that just opened.')
}

function showManual(r, message) {
  const w = r.cur && !r.cur.isDestroyed() ? r.cur : r.win
  r.manual = true
  return { state: 'manual', message, visible: !w.isDestroyed() }
}

/** Starts signing in as one type of user. */
async function start({ key, url, loginUrl, provider, checkUrl, typeName }) {
  key = cleanKey(key)
  closeRun(key)
  const win = makeWin(key, false)
  const origin = new URL(normUrl(url)).origin
  const r = { win, cur: win, origin, loginUrl: loginUrl || '', tries: { provider: 0, link: 0 }, provider: provider || '', typeName: typeName || key.replace(/^type-/, '') }
  runs.set(key, r)
  // Already signed in from last time? Look at this user's own start page (e.g. /junior/home) first.
  if (checkUrl) {
    await win.loadURL(normUrl(checkUrl)).catch(() => {})
    await settle(win.webContents)
    const s = await look(win.webContents)
    if (looksSignedIn(s, origin, loginUrl)) {
      const f = await readForm(win.webContents)
      if (f && f.setup && !f.pinLike) return advance(key)
      closeRun(key); return { state: 'done', url: s.url, already: true }
    }
    // Still signed in, but the site wants a PIN or code first: carry on from here.
    if (s && s.kind && s.kind !== 'email' && sameSite(s.url, origin)) return advance(key)
  }
  if (loginUrl) {
    await win.loadURL(normUrl(loginUrl)).catch(() => {})
    await settle(win.webContents)
    const s = await look(win.webContents)
    // Sites often send signed-in people straight past the sign-in page.
    if (looksSignedIn(s, origin, loginUrl)) {
      const f = await readForm(win.webContents)
      if (f && f.setup && !f.pinLike) return advance(key)
      closeRun(key); return { state: 'done', url: s.url, already: true }
    }
  } else {
    const f = await findLogin(win, url)
    r.loginUrl = f.loginUrl
  }
  return advance(key)
}

/** The owner gave us what the site asked for. Emails, passwords and PINs are saved encrypted; codes are used once. */
async function answer({ key, kind, value, force }) {
  key = cleanKey(key)
  const r = runs.get(key)
  if (!r) throw new Error('Start signing in again')
  const v = String(value || '').trim()
  if (!v) throw new Error('Type it in first')
  if (kind === 'email' && !force) {
    // The same account for two types of user usually means one of them can't see its own pages.
    const mail = v.toLowerCase()
    const other = [...new Set([...Object.keys(readAll()), ...mem.keys()])].find((k) => k !== key && k !== 'probe' && getSecret(k).email === mail)
    if (other) return { state: 'need', need: 'email', message: ASK.email, error: `You already used this email for ${other.replace(/^type-/, '').replace(/-/g, ' ')}. Each type of user needs its own account. Type a different one, or press Next again to use it anyway.`, same: true }
  }
  if (kind === 'link') {
    // Only a link to this website (or the sign-in service it sent the email from) is opened.
    let u
    try { u = new URL(v) } catch { return { state: 'need', need: 'link', message: ASK.link, error: 'That doesn’t look like a link. Copy the whole link from the email and paste it here.' } }
    if (!/^https?:$/.test(u.protocol)) return { state: 'need', need: 'link', message: ASK.link, error: 'That doesn’t look like a web link.' }
    r.link = u.href
    return advance(key)
  }
  if (kind === 'code') r.code = v.replace(/\s+/g, '')
  else setSecret(key, { [kind]: kind === 'email' ? v.toLowerCase() : v })
  return advance(key)
}

/**
 * The owner answered the site's setup questions. `answers` is a list of
 * { id, label, value } (or { id, label, option } for a choice). We type them in,
 * press Next and carry on. Nothing here is saved.
 */
async function setupAnswer({ key, answers }) {
  key = cleanKey(key)
  const r = runs.get(key)
  if (!r) throw new Error('Start signing in again')
  const w = r.cur && !r.cur.isDestroyed() ? r.cur : r.win
  const wc = w.webContents
  const list = Array.isArray(answers) ? answers : []
  const byId = (fields) => {
    const out = {}
    for (const a of list) {
      const f = fields.find((x) => x.id === a.id && x.label === a.label) || fields.find((x) => x.label === a.label && x.kind === a.kind)
      if (!f) continue
      if (a.option != null) { const i = (f.options || []).indexOf(a.option); if (i >= 0) out[f.id] = { option: i } } else out[f.id] = a.value
    }
    return out
  }
  let res = await run(wc, FILL_FORM(byId((r.form && r.form.fields) || []), false)).catch(() => ({ ok: false }))
  if (!res || !res.ok || res.missing) {
    // The page redrew since we read it: read it again and match the answers by their questions.
    const f = await readForm(wc)
    if (f) { r.form = f; res = await run(wc, FILL_FORM(byId(f.fields), false)).catch(() => ({ ok: false })) }
  }
  // Some choices open more questions: if so, ask those first.
  await sleep(500)
  const now = await readForm(wc)
  if (now && r.form && now.fields.length > r.form.fields.length && formSig(now) !== formSig(r.form)) {
    // Keep what was just filled in, and ask only for the new ones.
    const answered = new Set(list.map((a) => a.label))
    r.form = guess(now, r.typeName)
    return { state: 'setup', heading: now.heading, intro: now.intro, url: now.url, fields: r.form.fields.map((x) => (answered.has(x.label) ? { ...x, done: true } : x)) }
  }
  const pressed = await run(wc, FILL_FORM({}, true)).catch(() => ({ ok: true }))
  if (pressed && pressed.risky) return showManual(r, 'Your site wants this account to pay or subscribe before it can go on. Please finish it in the window that just opened.')
  if (pressed && pressed.enter) { wc.sendInputEvent({ type: 'keyDown', keyCode: 'Enter' }); wc.sendInputEvent({ type: 'keyUp', keyCode: 'Enter' }) }
  r.lastSetup = r.form ? formSig(r.form) : ''
  await sleep(1800)
  return advance(key)
}

/**
 * Goes back to the start of signing in, to use a different email (for example
 * when the first one was typed wrong). Forgets this type's email and password
 * and anything the site remembered from the half-done sign-in.
 */
async function back({ key, url, loginUrl, provider, typeName }) {
  key = cleanKey(key)
  closeRun(key)
  setSecret(key, { email: '', password: '', pin: '' })
  await ses(key).clearStorageData().catch(() => {})
  return start({ key, url, loginUrl, provider, typeName })
}

/** Shows the sign-in window so the owner can finish by hand. Resolves when they press Done or close it. */
function manual({ key }) {
  key = cleanKey(key)
  const r = runs.get(key)
  if (!r) throw new Error('Start signing in again')
  return new Promise((resolve) => {
    const w = r.cur && !r.cur.isDestroyed() ? r.cur : r.win
    let finished = false
    const finish = async () => {
      if (finished) return
      finished = true
      // Check the main window: that's where the site lands after signing in.
      const main = r.win
      let s = null
      if (!main.isDestroyed()) { await settle(main.webContents, 800); s = await look(main.webContents) }
      const ok = looksSignedIn(s, r.origin, r.loginUrl) || (s && s.url && sameSite(s.url, r.origin) && !s.kind && !s.providers.length && !s.hasLoginLink)
      closeRun(key)
      resolve(ok ? { state: 'done', url: s.url } : { state: 'manual', message: 'It doesn’t look signed in yet. Try again.', failed: true })
    }
    const deco = () => { if (!w.isDestroyed()) w.webContents.executeJavaScript(BAR('Finish signing in, then click')).catch(() => {}) }
    w.webContents.on('console-message', (...a) => { const m = typeof a[0] === 'object' && a[0] && 'message' in a[0] ? a[0].message : a[2]; if (m === '__ABH_DONE__') finish() })
    w.webContents.on('did-finish-load', () => setTimeout(deco, 700))
    w.webContents.on('did-navigate-in-page', () => setTimeout(deco, 500))
    // When the site lands back home signed in, finish by itself.
    const poll = setInterval(async () => {
      if (finished || r.win.isDestroyed()) return clearInterval(poll)
      const s = await look(r.win.webContents)
      if (looksSignedIn(s, r.origin, r.loginUrl)) { clearInterval(poll); finish() }
    }, 2500)
    w.on('closed', () => { clearInterval(poll); if (w === r.win) { finished = true; runs.delete(key); resolve({ state: 'manual', message: 'The window was closed before signing in.', failed: true }) } else setTimeout(finish, 1500) })
    w.setTitle('Finish signing in')
    w.show(); w.focus()
    deco()
  })
}

function cancel(key) { closeRun(key); return true }

const { explore } = require('./explore.cjs')
/** Reads every page this type of user sees, in their signed-in session. */
async function read({ key, start, url, publicPages }, progress) {
  // Read the part of the site they landed on after signing in (it may be app.yoursite.com, not www.yoursite.com).
  const origin = new URL(normUrl(start || url)).origin
  return explore({ session: ses(key), start: normUrl(start || url), origin, publicPages: publicPages || [] }, progress)
}

module.exports = { probe, start, answer, setupAnswer, back, manual, cancel, hints, forget, canEncrypt, partition, read, _test: { LOOK, CLICK, looksSignedIn, sameSite } }
