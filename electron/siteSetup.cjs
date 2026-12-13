// Finishes a site's own "set up your account" screens for a test account.
// No AI, only code.
//
// After signing in, many sites send a new account to a setup screen first:
// pick a role, type a name, choose a few options, tick the terms. We read what
// the screen asks for and hand those questions to the owner (with good guesses
// filled in, e.g. the role that matches the type of user). Then we type the
// answers in and press Next, until the site lets the account in. Screens with
// nothing to fill in (welcome slides) are moved past by themselves. Anything to
// do with payment is left to the owner.

const SETUP_PATH = /(complete-?setup|onboarding|\/setup\b|get-?started|getting-started|\/welcome\b|accept-terms|terms\/accept|complete-?profile|create-?profile|profile\/(new|setup|complete)|finish-?(setup|profile|signup)|choose-?(role|type|account)|select-?(role|type|account)|\/role\b)/i
const SETUP_HEAD = /(complete (your )?(profile|account|sign ?up|set ?up|registration)|finish (setting|signing|your)|set ?up your|let'?s (get|set) (you|started|up)|tell us (about|a bit|more)|choose (your|an?) (role|account|type|plan)|what (best )?describes you|who are you|how will you use|i am an?\b|i'?m an?\b|accept (the |our )?terms|agree to (the |our )?terms|create your profile|about you\b|almost (done|there))/i

// Runs in the page. Reads the questions on a setup screen and tags each one so
// FILL_FORM can find it again.
const READ_FORM = `(() => {
  const SETUP_PATH = ${SETUP_PATH}
  const SETUP_HEAD = ${SETUP_HEAD}
  const NEXT = /^(next|continue|save( and continue)?|save & continue|done|finish|finish setup|submit|get started|let'?s go|complete( setup| profile)?|create( my)?( account| profile)?|start|confirm|i agree|agree( and continue)?|accept( and continue)?|go|ok|okay|skip for now|maybe later|not now)\\b/i
  const BACK = /^(back|previous|prev|cancel|log ?out|sign ?out|close|skip)$/i
  const vis = (e) => { if (!e) return false; const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false; const cs = getComputedStyle(e); return cs.visibility !== 'hidden' && cs.display !== 'none' }
  const clean = (s) => String(s || '').replace(/\\s+/g, ' ').trim()
  const inNav = (e) => !!e.closest('nav,header,footer,[role=navigation],aside')
  const textOf = (e) => clean(e.getAttribute('aria-label') || e.innerText || e.value || e.getAttribute('title') || '')
  const labelFor = (el) => {
    let t = ''
    if (el.id) { const l = document.querySelector('label[for="' + CSS.escape(el.id) + '"]'); if (l) t = l.innerText }
    if (!t) { const l = el.closest('label'); if (l) t = l.innerText }
    if (!t) t = el.getAttribute('aria-label') || ''
    if (!t && el.getAttribute('aria-labelledby')) { const l = document.getElementById(el.getAttribute('aria-labelledby')); if (l) t = l.innerText }
    if (!t) { let p = el.previousElementSibling; for (let i = 0; i < 3 && p && !t; i++, p = p.previousElementSibling) if (!p.matches('input,select,textarea,button')) t = p.innerText }
    if (!t) { const par = el.parentElement; const prev = par && par.previousElementSibling; if (prev && !prev.querySelector('input,select,textarea')) t = prev.innerText }
    return clean(t || el.getAttribute('placeholder') || el.name || '').replace(/\\s*\\*$/, '').slice(0, 90)
  }
  const main = document.querySelector('main,[role=main]') || document.body
  const heading = clean(([...document.querySelectorAll('h1,h2,[role=heading]')].find(vis) || {}).innerText || '').slice(0, 120)
  const intro = clean(([...main.querySelectorAll('p')].find((p) => vis(p) && clean(p.innerText).length > 15) || {}).innerText || '').slice(0, 220)
  const path = location.hash.startsWith('#/') ? location.hash.slice(1) : location.pathname
  document.querySelectorAll('[data-abh-f],[data-abh-o]').forEach((e) => { e.removeAttribute('data-abh-f'); e.removeAttribute('data-abh-o') })
  const fields = []
  const add = (f, el) => { f.id = String(fields.length); fields.push(f); if (el) el.setAttribute('data-abh-f', f.id); return f }
  // Boxes, lists and text areas.
  for (const el of main.querySelectorAll('input, select, textarea')) {
    if (!vis(el) && !(el.type === 'checkbox' || el.type === 'radio')) continue
    if (el.disabled || el.readOnly || inNav(el)) continue
    const type = (el.type || '').toLowerCase()
    if (/^(hidden|submit|button|image|reset|file|search|range|color)$/.test(type)) continue
    if (type === 'radio') continue // handled as groups below
    if (type === 'checkbox') {
      const box = el.closest('label') || el.parentElement
      if (!vis(el) && !vis(box)) continue
      add({ kind: 'checkbox', label: labelFor(el) || 'Tick this', checked: el.checked, required: el.required }, el)
      continue
    }
    if (el.tagName === 'SELECT') { add({ kind: 'select', label: labelFor(el), options: [...el.options].filter((o) => o.value !== '' && !o.disabled).map((o) => clean(o.text)).slice(0, 40), value: el.value ? clean(el.options[el.selectedIndex] && el.options[el.selectedIndex].text) : '', required: el.required }, el); continue }
    const kind = el.tagName === 'TEXTAREA' ? 'textarea' : /^(email|tel|number|date|url|password|time|month)$/.test(type) ? type : 'text'
    add({ kind, label: labelFor(el), value: kind === 'password' ? '' : el.value, required: el.required, placeholder: clean(el.placeholder).slice(0, 60) }, el)
  }
  // Radio groups.
  const groups = new Map()
  for (const el of main.querySelectorAll('input[type=radio], [role=radio]')) {
    if (inNav(el)) continue
    const box = el.closest('label') || el
    if (!vis(el) && !vis(box)) continue
    const g = el.name || (el.closest('[role=radiogroup]') && (el.closest('[role=radiogroup]').id || 'rg')) || 'radio'
    if (!groups.has(g)) groups.set(g, [])
    groups.get(g).push(el)
  }
  for (const [, els] of groups) {
    if (els.length < 2) continue
    const rg = els[0].closest('[role=radiogroup],fieldset')
    const legend = rg ? clean((rg.querySelector('legend,[id]') || {}).innerText || rg.getAttribute('aria-label') || '') : ''
    const f = add({ kind: 'choice', label: legend.slice(0, 90) || 'Pick one', options: [], value: '' })
    els.forEach((el, j) => { const t = clean(el.getAttribute('aria-label') || (el.closest('label') || {}).innerText || labelFor(el) || el.value).slice(0, 70); f.options.push(t); el.setAttribute('data-abh-o', f.id + '-' + j); if (el.checked || el.getAttribute('aria-checked') === 'true') f.value = t })
  }
  // Rows of picture cards or buttons to choose from ("I'm a Parent", "I'm a Junior").
  const btns = [...main.querySelectorAll('button, [role=button], [role=option], [aria-pressed]')].filter((b) => vis(b) && !inNav(b) && b.type !== 'submit')
  const byParent = new Map()
  for (const b of btns) {
    const t = textOf(b)
    if (!t || t.length > 80 || NEXT.test(t) || BACK.test(t) || /with (google|apple|microsoft|facebook)/i.test(t)) continue
    const p = b.parentElement
    if (!byParent.has(p)) byParent.set(p, [])
    byParent.get(p).push(b)
  }
  for (const [p, bs] of byParent) {
    if (bs.length < 2 || bs.length > 12) continue
    const box = p.closest('section,fieldset,div') || p
    const near = box.previousElementSibling
    const label = clean((box.querySelector('h2,h3,legend,label,p') || near || {}).innerText || '').slice(0, 90)
    const f = add({ kind: 'choice', label: label && !bs.some((b) => textOf(b) === label) ? label : 'Pick one', options: [], value: '' })
    bs.forEach((b, j) => { f.options.push(textOf(b).split(/\\n/)[0].slice(0, 70)); b.setAttribute('data-abh-o', f.id + '-' + j); if (b.getAttribute('aria-pressed') === 'true' || b.getAttribute('aria-selected') === 'true' || b.getAttribute('data-state') === 'on' || b.getAttribute('data-state') === 'checked') f.value = f.options[j] })
  }
  const allBtns = [...document.querySelectorAll('button, [role=button], input[type=submit], a')].filter((b) => vis(b) && !inNav(b))
  const next = allBtns.find((b) => (b.type === 'submit' || b.tagName === 'BUTTON') && NEXT.test(textOf(b))) || allBtns.find((b) => NEXT.test(textOf(b)))
  const all = clean(main.innerText).slice(0, 4000)
  const pathHit = SETUP_PATH.test(path)
  const headHit = SETUP_HEAD.test(heading) || SETUP_HEAD.test(intro)
  const payment = fields.some((f) => /card (number|no)|cvc|cvv|expir|billing|iban|bsb|account number/i.test(f.label + ' ' + (f.placeholder || ''))) || /\\b(card number|cvc|cvv)\\b/i.test(all)
  const errors = clean([...main.querySelectorAll('[role=alert], [aria-invalid=true] + *, .error, [class*=error i], [class*=destructive i], [class*=invalid i]')].filter((e) => vis(e) && clean(e.innerText).length > 2 && clean(e.innerText).length < 200).map((e) => clean(e.innerText)).filter((t, i, a) => a.indexOf(t) === i).join(' ')).slice(0, 220)
  return {
    url: location.href, path, heading, intro, errors,
    setup: (pathHit || headHit) && (fields.length > 0 || !!next),
    fields, next: next ? textOf(next).slice(0, 40) : '', payment,
    pinLike: /\\bpin\\b/i.test(heading) || /\\/pin\\b/i.test(path),
  }
})()`

// Runs in the page. Types the owner's answers in and presses Next.
const FILL_FORM = (answers, press) => `(async () => {
  const answers = ${JSON.stringify(answers || {})}
  const NEXT = /^(next|continue|save( and continue)?|save & continue|done|finish|finish setup|submit|get started|let'?s go|complete( setup| profile)?|create( my)?( account| profile)?|start|confirm|i agree|agree( and continue)?|accept( and continue)?|go|ok|okay|skip for now|maybe later|not now)\\b/i
  const RISKY = /\\b(pay|buy|purchase|subscribe|checkout|upgrade|delete|remove)\\b/i
  const clean = (s) => String(s || '').replace(/\\s+/g, ' ').trim()
  const vis = (e) => { if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && getComputedStyle(e).visibility !== 'hidden' }
  const inNav = (e) => !!e.closest('nav,header,footer,[role=navigation],aside')
  const textOf = (e) => clean(e.getAttribute('aria-label') || e.innerText || e.value || e.getAttribute('title') || '')
  const wait = (ms) => new Promise((r) => setTimeout(r, ms))
  const setVal = (el, v) => { el.focus(); const d = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value'); d && d.set ? d.set.call(el, v) : (el.value = v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); el.dispatchEvent(new Event('blur', { bubbles: true })) }
  let missing = 0
  for (const [id, a] of Object.entries(answers)) {
    if (a == null || a === '') continue
    const el = document.querySelector('[data-abh-f="' + id + '"]')
    if (typeof a === 'object' && 'option' in a) {
      const o = document.querySelector('[data-abh-o="' + id + '-' + a.option + '"]')
      if (!o) { missing++; continue }
      ;(o.closest('label') && o.tagName === 'INPUT' && !vis(o) ? o.closest('label') : o).click()
      await wait(250)
      continue
    }
    if (!el) { missing++; continue }
    if (el.type === 'checkbox') { if (!!a !== el.checked) { (vis(el) ? el : el.closest('label') || el.parentElement).click() } await wait(150); continue }
    if (el.tagName === 'SELECT') {
      const opt = [...el.options].find((o) => clean(o.text) === String(a)) || [...el.options].find((o) => clean(o.text).toLowerCase().includes(String(a).toLowerCase()))
      if (opt) { el.value = opt.value; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })) }
      continue
    }
    setVal(el, String(a))
    await wait(120)
  }
  if (!${press ? 'true' : 'false'}) return { ok: true, missing }
  await wait(400)
  const all = [...document.querySelectorAll('button, [role=button], input[type=submit], a')].filter((b) => vis(b) && !inNav(b) && !b.disabled && b.getAttribute('aria-disabled') !== 'true')
  const btn = all.find((b) => (b.type === 'submit' || b.tagName === 'BUTTON') && NEXT.test(textOf(b))) || all.find((b) => NEXT.test(textOf(b)))
  if (btn && RISKY.test(textOf(btn))) return { ok: false, risky: true }
  if (btn) { btn.click(); return { ok: true, missing, pressed: textOf(btn) } }
  const form = document.querySelector('main form, form')
  if (form && form.requestSubmit) { form.requestSubmit(); return { ok: true, missing, pressed: 'form' } }
  return { ok: true, missing, enter: true }
})()`

const sing = (s) => String(s || '').toLowerCase().replace(/ies$/, 'y').replace(/s$/, '').trim()

/** Fills in answers we can guess, so the owner only has to check them. */
function guess(form, typeName) {
  const want = sing(typeName)
  for (const f of form.fields) {
    if ((f.kind === 'choice' || f.kind === 'select') && f.options && want && want !== 'everyone' && !f.value) {
      const i = f.options.findIndex((o) => { const w = o.toLowerCase(); return w === want || sing(w) === want || new RegExp('\\b' + want.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + 's?\\b').test(w) })
      if (i >= 0) f.guess = f.options[i]
    }
  }
  return form
}

module.exports = { READ_FORM, FILL_FORM, SETUP_PATH, guess }
