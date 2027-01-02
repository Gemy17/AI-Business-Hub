// Marketing AI: linking social accounts and posting to them, from the owner's own computer.
//
// Linking: opens the platform's own sign-in page in the person's normal web browser (Google refuses to sign people
// in inside an app's window), catches the sign-in code at an address on this computer when the platform sends them
// back, and asks the Hub's "social" backend (which keeps the developer-app secrets) to swap it for
// tokens. Facebook is the exception: it still uses a window in the Hub. Tokens are saved here, encrypted with the computer's own key (Electron safeStorage), per business, and
// never handed to the app's screens. Each business signs in in its own browser session, so one business's
// logins never show up for another.
//
// Posting: straight from this computer to each platform's official API.
const { app, BrowserWindow, safeStorage, session, shell } = require('electron')
const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')

const API = process.env.SOCIAL_API || 'https://jclxybujlsmbaevxpdim.supabase.co/functions/v1/social'
const GRAPH = 'https://graph.facebook.com/v21.0'
const UA = 'AIBusinessHub/1.0 (marketing tool)'
const file = () => path.join(app.getPath('userData'), 'marketing-accounts.json')

function readAll() { try { return JSON.parse(fs.readFileSync(file(), 'utf8')) } catch { return {} } }
function writeAll(o) { fs.writeFileSync(file(), JSON.stringify(o)) }
const enc = (o) => { const s = JSON.stringify(o); return safeStorage.isEncryptionAvailable() ? { e: safeStorage.encryptString(s).toString('base64') } : { p: s } }
const dec = (x) => { if (!x) return null; try { return JSON.parse(x.e ? safeStorage.decryptString(Buffer.from(x.e, 'base64')) : x.p) } catch { return null } }
const safeId = (s) => String(s || '').replace(/[^a-z0-9_-]/gi, '').slice(0, 40)
function load(biz, p) { return dec(readAll()[safeId(biz)]?.[p]) }
function save(biz, p, data) { const all = readAll(); const b = safeId(biz); all[b] = { ...(all[b] || {}), [p]: enc(data) }; writeAll(all) }
function drop(biz, p) { const all = readAll(); const b = safeId(biz); if (all[b]) { delete all[b][p]; writeAll(all) } }

async function backend(body) {
  let r
  try { r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) } catch { throw new Error('NO_INTERNET') }
  // 404: the Hub's social service hasn't been put online yet, so linking isn't available.
  if (r.status === 404) throw new Error('NOT_READY')
  const j = await r.json().catch(() => ({}))
  if (!r.ok || j.error) throw new Error(j.error || `The Hub's social service didn't answer (${r.status}).`)
  return j
}

let cfgCache = null
async function config() {
  if (cfgCache && Date.now() - cfgCache.at < 10 * 60_000) return cfgCache.data
  const j = await backend({ op: 'config' })
  cfgCache = { at: Date.now(), data: j.platforms || {} }
  return cfgCache.data
}

const b64url = (buf) => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

const LOCAL = { host: '127.0.0.1', port: 53682, path: '/callback' }
const page = (title, text) => `<!doctype html><meta charset="utf-8"><title>${title}</title><body style="font:16px system-ui,sans-serif;background:#0a0a0a;color:#fff;display:grid;place-items:center;height:100vh;margin:0;text-align:center"><div><h1 style="font-size:26px;margin:0 0 8px">${title}</h1><p style="color:#aaa;margin:0">${text}</p></div>`

let stopWaiting = null
/** Stops waiting for a sign-in in the browser (the person pressed Cancel, or started another one). */
function cancelSignIn() { stopWaiting?.(new Error('Linking was cancelled.')); return true }

/**
 * Opens the platform's sign-in in the person's own browser and waits for the code to come back to this computer.
 * Only an answer carrying this sign-in's own `state` is accepted.
 */
async function signInBrowser(url, state) {
  cancelSignIn()
  let finish
  const answer = new Promise((resolve, reject) => { finish = (err, code) => (err ? reject(err) : resolve(code)) })
  answer.catch(() => {})
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, `http://${LOCAL.host}`)
    const say = (status, title, text) => { res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', Connection: 'close' }); res.end(page(title, text)) }
    if (u.pathname !== LOCAL.path) return say(404, 'Nothing here', '')
    if (u.searchParams.get('state') !== state) return say(400, 'That sign-in has run out', 'Go back to AI Business Hub and press Link again.')
    const code = u.searchParams.get('code')
    if (code) { say(200, 'Almost done', 'You can close this tab and go back to AI Business Hub.'); return finish(null, code) }
    say(200, 'Not linked', 'You can close this tab and go back to AI Business Hub.')
    const err = u.searchParams.get('error') || ''
    finish(new Error(!err || /denied|cancel/i.test(err) ? 'Linking was cancelled.' : `The platform said: ${u.searchParams.get('error_description') || err}`))
  })
  const stop = (err) => finish(err)
  stopWaiting = stop
  const timer = setTimeout(() => finish(new Error('That took too long, so the sign-in stopped. Press Link to try again.')), 10 * 60_000)
  try {
    // A sign-in that was just cancelled may need a moment to let go of the address.
    for (let i = 0; ; i++) {
      try { await new Promise((ok, no) => { server.once('error', no); server.listen(LOCAL.port, LOCAL.host, () => { server.removeListener('error', no); ok() }) }); break } catch (e) {
        if (i >= 10) throw new Error('Another program on this computer is using what the Hub needs to link accounts. Restart the computer and try again.')
        await new Promise((r) => setTimeout(r, 200))
      }
    }
    if (stopWaiting === stop) await shell.openExternal(url)
    return await answer
  } finally {
    clearTimeout(timer)
    if (stopWaiting === stop) stopWaiting = null
    server.close(); server.closeIdleConnections?.()
  }
}

/** Facebook only: its sign-in in a window of the Hub, until it sends the owner back with a code. */
function signIn(biz, url, redirect, partition = `persist:mkt-${safeId(biz)}`, title = 'Link your account') {
  return new Promise((resolve, reject) => {
    const w = new BrowserWindow({ width: 520, height: 720, title, autoHideMenuBar: true, webPreferences: { session: session.fromPartition(partition), sandbox: true, contextIsolation: true } })
    let done = false
    const finish = (err, val) => { if (done) return; done = true; try { w.close() } catch {} ; err ? reject(err) : resolve(val) }
    const check = (e, u) => {
      if (!u || !u.startsWith(redirect)) return
      if (e && e.preventDefault) e.preventDefault()
      const q = new URL(u)
      const code = q.searchParams.get('code')
      const err = q.searchParams.get('error_description') || q.searchParams.get('error')
      if (code) finish(null, { code, state: q.searchParams.get('state') })
      else finish(new Error(err ? `The platform said: ${err}` : 'Linking was cancelled.'))
    }
    w.webContents.on('will-redirect', check)
    w.webContents.on('will-navigate', check)
    w.webContents.on('did-fail-load', (_e, _c, _d, u) => check(null, u))
    w.webContents.session.webRequest.onBeforeRequest({ urls: [redirect.replace(/\?.*$/, '') + '*'] }, (d, cb) => { cb({ cancel: true }); check(null, d.url) })
    w.on('closed', () => finish(new Error('Linking was cancelled.')))
    w.loadURL(url)
  })
}

async function connect({ business, platform }) {
  let cfg = await config().catch((e) => { throw new Error(e.message === 'NO_INTERNET' ? 'NO_INTERNET' : 'NOT_READY') })
  const p = platform === 'instagram' ? 'facebook' : platform
  // Not ready a moment ago? Ask again, in case it has just been switched on.
  if (!cfg[p]) { cfgCache = null; cfg = await config().catch(() => ({})) }
  const c = cfg[p]
  if (!c) throw new Error('NOT_READY')
  const verifier = b64url(crypto.randomBytes(32))
  const state = b64url(crypto.randomBytes(12))
  const q = new URLSearchParams({ [c.clientParam || 'client_id']: c.clientId, redirect_uri: c.redirect, response_type: 'code', scope: c.scope, state, ...(c.extra || {}) })
  if (c.pkce) { q.set('code_challenge', b64url(crypto.createHash('sha256').update(verifier).digest())); q.set('code_challenge_method', 'S256') }
  let code
  if (p === 'facebook') {
    const r = await signIn(business, `${c.authorize}?${q}`, c.redirect)
    if (r.state && r.state !== state) throw new Error('The sign-in didn’t match. Please try again.')
    code = r.code
  } else code = await signInBrowser(`${c.authorize}?${q}`, state)
  const data = await backend({ op: 'exchange', platform: p, code, verifier })
  if (p === 'facebook') {
    const pages = data.pages || []
    if (!pages.length) throw new Error('No Facebook Page found. Posts go to a Facebook Page (not a personal profile), so create a Page or ask to be made an admin of one.')
    save(business, 'facebook', { pages, page: pages[0].id })
    return { name: pages[0].name, targets: pages.map((x) => ({ id: x.id, name: x.name, ig: x.ig ? '@' + x.ig.username : '' })), instagram: pages[0].ig ? '@' + pages[0].ig.username : '' }
  }
  save(business, p, { ...data, target: data.locations?.[0]?.id || '' })
  return { name: data.name, targets: (data.locations || []).map((x) => ({ id: x.id, name: x.name })) }
}

function setTarget({ business, platform, target }) {
  const p = platform === 'instagram' ? 'facebook' : platform
  const d = load(business, p)
  if (!d) throw new Error('Not linked')
  if (p === 'facebook') d.page = target; else d.target = target
  save(business, p, d)
  return true
}

function forget({ business, platform }) {
  if (platform === 'all') { const all = readAll(); delete all[safeId(business)]; writeAll(all); session.fromPartition(`persist:mkt-${safeId(business)}`).clearStorageData().catch(() => {}); return true }
  drop(business, platform === 'instagram' ? 'facebook' : platform)
  return true
}

async function token(business, p) {
  const d = load(business, p)
  if (!d) throw new Error('This account isn’t linked any more. Link it again in Social Autopilot.')
  if (d.expires && Date.now() > d.expires && d.refresh) {
    let t
    try { t = await backend({ op: 'refresh', platform: p, refresh: d.refresh }) } catch (e) {
      // Taken back by the owner, or too old: show it as not linked, so the Link button comes back.
      if (/expired or revoked|invalid_grant|token (was|is) (revoked|invalid)/i.test(e.message)) { drop(business, p); throw new Error('This account’s link ran out. Link it again in Posts, then Accounts.') }
      throw e
    }
    Object.assign(d, t)
    save(business, p, d)
  }
  return d
}

async function api(url, init = {}) {
  const r = await fetch(url, { ...init, headers: { 'User-Agent': UA, ...(init.headers || {}) } })
  const t = await r.text()
  let j = {}
  try { j = JSON.parse(t) } catch { j = { raw: t.slice(0, 200) } }
  if (!r.ok || j.error) {
    const m = j.error?.message || j.error_description || j.detail || j.title || (Array.isArray(j.json?.errors) && j.json.errors[0]?.[1]) || (typeof j.error === 'string' ? j.error : '') || j.raw || `HTTP ${r.status}`
    throw new Error(String(m).slice(0, 300))
  }
  return j
}

function dataUrlToBlob(dataUrl) {
  const m = /^data:([^;]+);base64,(.+)$/.exec(dataUrl || '')
  if (!m) return null
  return new Blob([Buffer.from(m[2], 'base64')], { type: m[1] })
}

// The backend only stores a picture for someone who proves they have a linked Instagram or Google account.
async function publicImage(image, platform, accessToken) { return (await backend({ op: 'upload', image, platform, token: accessToken })).url }

/** YouTube refuses < and > in titles and descriptions. */
const ytText = (s) => String(s || '').replace(/[<>]/g, '').trim()
/** Is this video on this computer? A teammate's Hub knows about the post, but not the file. */
const hasFile = ({ path: f }) => !!f && fs.existsSync(f)

/** Posts one item to one platform. Returns { url } of the post when the platform gives one. */
async function post({ business, platform, text, title, image, video, link, target }) {
  switch (platform) {
    case 'facebook': {
      const d = await token(business, 'facebook')
      const pg = d.pages.find((x) => x.id === d.page) || d.pages[0]
      if (image) {
        const fd = new FormData(); fd.append('caption', text); fd.append('access_token', pg.token); fd.append('source', dataUrlToBlob(image), 'post.png')
        const r = await api(`${GRAPH}/${pg.id}/photos`, { method: 'POST', body: fd })
        return { url: `https://www.facebook.com/${r.post_id || r.id}` }
      }
      const r = await api(`${GRAPH}/${pg.id}/feed`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ message: text, access_token: pg.token, ...(link ? { link } : {}) }) })
      return { url: `https://www.facebook.com/${r.id}` }
    }
    case 'instagram': {
      const d = await token(business, 'facebook')
      const pg = d.pages.find((x) => x.id === d.page) || d.pages[0]
      if (!pg.ig) throw new Error('This Facebook Page has no Instagram business account linked to it. Link them in Instagram settings, then link Facebook here again.')
      if (!image) throw new Error('Instagram posts need a picture.')
      const url = await publicImage(image, 'instagram', pg.token)
      const c = await api(`${GRAPH}/${pg.ig.id}/media`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ image_url: url, caption: text, access_token: pg.token }) })
      // Instagram needs a moment to fetch the picture before it can be published.
      for (let i = 0; i < 10; i++) {
        const s = await api(`${GRAPH}/${c.id}?fields=status_code&access_token=${pg.token}`)
        if (s.status_code === 'FINISHED') break
        if (s.status_code === 'ERROR') throw new Error('Instagram couldn’t read the picture.')
        await new Promise((r) => setTimeout(r, 2000))
      }
      const r = await api(`${GRAPH}/${pg.ig.id}/media_publish`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ creation_id: c.id, access_token: pg.token }) })
      return { url: `https://www.instagram.com/${pg.ig.username}/`, id: r.id }
    }
    case 'google': {
      const d = await token(business, 'google')
      if (!d.target) throw new Error('Pick which Google Business location to post to.')
      const body = { languageCode: 'en', summary: text, topicType: 'STANDARD', ...(link ? { callToAction: { actionType: 'LEARN_MORE', url: link } } : {}), ...(image ? { media: [{ mediaFormat: 'PHOTO', sourceUrl: await publicImage(image, 'google', d.access) }] } : {}) }
      const r = await api(`https://mybusiness.googleapis.com/v4/${d.target}/localPosts`, { method: 'POST', headers: { Authorization: `Bearer ${d.access}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      return { url: r.searchUrl || '' }
    }
    case 'x': {
      const d = await token(business, 'x')
      const auth = { Authorization: `Bearer ${d.access}` }
      let media
      if (image) {
        const fd = new FormData(); fd.append('media', dataUrlToBlob(image), 'post.png'); fd.append('media_category', 'tweet_image')
        const m = await api('https://api.x.com/2/media/upload', { method: 'POST', headers: auth, body: fd })
        media = m.data?.id || m.id || m.media_id_string
      }
      const r = await api('https://api.x.com/2/tweets', { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ text, ...(media ? { media: { media_ids: [String(media)] } } : {}) }) })
      return { url: `https://x.com/i/web/status/${r.data?.id}` }
    }
    case 'reddit': {
      const d = await token(business, 'reddit')
      const sr = String(target || '').replace(/^\/?r\//i, '').trim()
      if (!sr) throw new Error('Pick which Reddit group (subreddit) to post in.')
      const r = await api('https://oauth.reddit.com/api/submit', { method: 'POST', headers: { Authorization: `Bearer ${d.access}`, 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ sr, kind: 'self', title: (title || text).slice(0, 300), text, api_type: 'json', resubmit: 'true' }) })
      if (r.json?.errors?.length) throw new Error(r.json.errors.map((e) => e[1]).join('; '))
      return { url: r.json?.data?.url || '' }
    }
    case 'youtube': {
      const d = await token(business, 'youtube')
      if (!video || !fs.existsSync(video)) throw new Error('Pick a video file to upload.')
      const size = fs.statSync(video).size
      const init = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
        method: 'POST',
        headers: { Authorization: `Bearer ${d.access}`, 'Content-Type': 'application/json', 'X-Upload-Content-Length': String(size), 'X-Upload-Content-Type': 'video/*' },
        body: JSON.stringify({ snippet: { title: ytText(title || text).replace(/\s+/g, ' ').slice(0, 100) || 'New video', description: ytText(text).slice(0, 4900) }, status: { privacyStatus: 'public', selfDeclaredMadeForKids: false } }),
      })
      if (!init.ok) throw new Error(`YouTube said no (${init.status}): ${(await init.text()).slice(0, 200)}`)
      const up = await fetch(init.headers.get('location'), { method: 'PUT', headers: { 'Content-Length': String(size) }, body: fs.readFileSync(video) })
      const j = await up.json().catch(() => ({}))
      if (!up.ok) throw new Error(j.error?.message || `Upload failed (${up.status})`)
      return { url: `https://youtu.be/${j.id}` }
    }
    case 'tiktok': {
      const d = await token(business, 'tiktok')
      if (!video || !fs.existsSync(video)) throw new Error('Pick a video file to upload.')
      const size = fs.statSync(video).size
      // Until TikTok audits the Hub's app, posts can only be private (SELF_ONLY).
      const init = await api('https://open.tiktokapis.com/v2/post/publish/video/init/', {
        method: 'POST',
        headers: { Authorization: `Bearer ${d.access}`, 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify({ post_info: { title: text.slice(0, 2200), privacy_level: process.env.TIKTOK_PUBLIC === '1' ? 'PUBLIC_TO_EVERYONE' : 'SELF_ONLY' }, source_info: { source: 'FILE_UPLOAD', video_size: size, chunk_size: size, total_chunk_count: 1 } }),
      })
      const put = await fetch(init.data.upload_url, { method: 'PUT', headers: { 'Content-Type': 'video/mp4', 'Content-Length': String(size), 'Content-Range': `bytes 0-${size - 1}/${size}` }, body: fs.readFileSync(video) })
      if (!put.ok) throw new Error(`TikTok upload failed (${put.status})`)
      return { url: '' }
    }
  }
  throw new Error('Unknown platform')
}

async function status({ business }) {
  let ready = {}
  let error = ''
  try { const c = await config(); ready = Object.fromEntries(Object.keys(c).map((k) => [k, true])); if (c.facebook) ready.instagram = true } catch (e) { error = e.message === 'NOT_READY' ? '' : e.message === 'NO_INTERNET' ? 'No internet connection, so linking can’t be checked right now.' : e.message }
  const linked = {}
  for (const p of ['facebook', 'google', 'youtube', 'x', 'reddit', 'tiktok']) {
    const d = load(business, p)
    if (!d) continue
    if (p === 'facebook') {
      const pg = d.pages.find((x) => x.id === d.page) || d.pages[0]
      linked.facebook = { name: pg?.name, target: pg?.id, targets: d.pages.map((x) => ({ id: x.id, name: x.name })) }
      if (pg?.ig) linked.instagram = { name: '@' + pg.ig.username }
    } else linked[p] = { name: d.name, target: d.target, targets: (d.locations || []).map((x) => ({ id: x.id, name: x.name })) }
  }
  return { ready, linked, error }
}

module.exports = { connect, setTarget, forget, post, status, hasFile, cancelSignIn, signInBrowser, backend, b64url, safeId }
