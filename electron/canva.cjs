// Canva: each business links its OWN Canva account (a free one is fine) once, in the Hub's onboarding or in
// Settings → Linked accounts. Every tool then uses that link through this file, with plain code and no AI:
// list the owner's designs, bring one in as a picture, send a picture to Canva and open it there to edit.
//
// Linking works like the social accounts (social.cjs): Canva's own sign-in opens in a window, the Hub's
// "social" backend swaps the sign-in code for tokens (it holds the Canva app's secret), and the tokens are kept
// here, encrypted with this computer's key, per business. They never reach the app's screens, and one business's
// Canva is never used for another.
const { app, safeStorage, session } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { signIn, backend, b64url, safeId } = require('./social.cjs')

const API = 'https://api.canva.com/rest/v1'
const file = () => path.join(app.getPath('userData'), 'canva-accounts.json')
const partition = (biz) => `persist:canva-${safeId(biz)}`

function readAll() { try { return JSON.parse(fs.readFileSync(file(), 'utf8')) } catch { return {} } }
function writeAll(o) { fs.writeFileSync(file(), JSON.stringify(o)) }
const enc = (o) => { const s = JSON.stringify(o); return safeStorage.isEncryptionAvailable() ? { e: safeStorage.encryptString(s).toString('base64') } : { p: s } }
const dec = (x) => { if (!x) return null; try { return JSON.parse(x.e ? safeStorage.decryptString(Buffer.from(x.e, 'base64')) : x.p) } catch { return null } }
const load = (biz) => dec(readAll()[safeId(biz)])
function save(biz, d) { const all = readAll(); all[safeId(biz)] = enc(d); writeAll(all) }

async function canvaConfig() {
  let j
  try { j = await backend({ op: 'config' }) } catch (e) { throw new Error(e.message === 'NO_INTERNET' ? 'NO_INTERNET' : 'NOT_READY') }
  const c = j.platforms?.canva
  if (!c) throw new Error('NOT_READY')
  return c
}

async function status({ business }) {
  const d = business ? load(business) : null
  let ready = false
  let error = ''
  try { await canvaConfig(); ready = true } catch (e) { if (e.message === 'NO_INTERNET') error = 'No internet connection right now.' }
  return { ready, linked: !!d, name: d?.name || '', linkedAt: d?.linkedAt || '', error }
}

async function connect({ business }) {
  if (!business) throw new Error('Finish your business details first.')
  const c = await canvaConfig()
  const verifier = b64url(crypto.randomBytes(48))
  const state = b64url(crypto.randomBytes(16))
  const q = new URLSearchParams({ client_id: c.clientId, redirect_uri: c.redirect, response_type: 'code', scope: c.scope, state, code_challenge: b64url(crypto.createHash('sha256').update(verifier).digest()), code_challenge_method: 'S256' })
  const { code, state: back } = await signIn(business, `${c.authorize}?${q}`, c.redirect, partition(business), 'Link your Canva account')
  if (back !== state) throw new Error('The sign-in didn’t match. Please try again.')
  const t = await backend({ op: 'exchange', platform: 'canva', code, verifier })
  const d = { ...t, linkedAt: new Date().toISOString() }
  save(business, d)
  return { name: d.name }
}

function forget({ business }) {
  if (business === '*') {
    for (const b of Object.keys(readAll())) session.fromPartition(partition(b)).clearStorageData().catch(() => {})
    writeAll({})
    return true
  }
  const all = readAll(); delete all[safeId(business)]; writeAll(all)
  session.fromPartition(partition(business)).clearStorageData().catch(() => {})
  return true
}

// Canva refresh tokens work only once, and using one twice cancels the whole link. So only one refresh runs per
// business at a time, and the new tokens are saved straight away.
const refreshing = new Map()
async function token(business) {
  const d = load(business)
  if (!d) throw new Error('Canva isn’t linked. Link it in Settings → Linked accounts.')
  if (!d.expires || Date.now() < d.expires) return d.access
  if (!refreshing.has(business)) {
    refreshing.set(business, (async () => {
      try {
        const t = await backend({ op: 'refresh', platform: 'canva', refresh: d.refresh })
        save(business, { ...d, ...t })
        return t.access
      } catch (e) {
        if (/invalid_grant|revoked|used/i.test(e.message)) { forget({ business }); throw new Error('Your Canva link ran out. Link Canva again in Settings → Linked accounts.') }
        throw e
      } finally { refreshing.delete(business) }
    })())
  }
  return refreshing.get(business)
}

async function call(business, p, init = {}) {
  const r = await fetch(API + p, { ...init, headers: { Authorization: `Bearer ${await token(business)}`, ...(init.headers || {}) } })
  const text = await r.text()
  let j = {}
  try { j = JSON.parse(text) } catch { j = { message: text.slice(0, 200) } }
  if (r.status === 401) throw new Error('Canva said this link isn’t allowed any more. Link Canva again in Settings → Linked accounts.')
  if (r.status === 429) throw new Error('Canva asked us to slow down. Try again in a minute.')
  if (!r.ok) throw new Error(j.message || j.error?.message || `Canva didn’t answer (${r.status}).`)
  return j
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
/** Canva does uploads and exports as jobs: ask again until it's finished (up to about a minute). */
async function waitJob(business, p, first) {
  let job = first.job
  for (let i = 0; i < 40 && job.status === 'in_progress'; i++) { await sleep(i < 5 ? 800 : 1500); job = (await call(business, p + job.id)).job }
  if (job.status !== 'success') throw new Error(job.error?.message || 'Canva couldn’t finish that. Please try again.')
  return job
}

async function asDataUrl(url, maxBytes = 15_000_000) {
  const r = await fetch(url)
  if (!r.ok) throw new Error('Couldn’t download it from Canva.')
  const buf = Buffer.from(await r.arrayBuffer())
  if (buf.length > maxBytes) throw new Error('That design is too big to bring in.')
  return `data:${r.headers.get('content-type') || 'image/png'};base64,${buf.toString('base64')}`
}

/** The owner's recent Canva designs, with small pictures (fetched here so the screens never load from Canva). */
async function designs({ business, query, continuation }) {
  const q = new URLSearchParams({ limit: '24', sort_by: query ? 'relevance' : 'modified_descending', ownership: 'any' })
  if (query) q.set('query', String(query).slice(0, 200))
  if (continuation) q.set('continuation', continuation)
  const j = await call(business, `/designs?${q}`)
  const items = await Promise.all((j.items || []).map(async (x) => ({
    id: x.id,
    title: x.title || 'Untitled design',
    edit: x.urls?.edit_url || '',
    pages: x.page_count || 1,
    w: x.thumbnail?.width || 0,
    h: x.thumbnail?.height || 0,
    updated: x.updated_at ? x.updated_at * 1000 : 0,
    thumb: x.thumbnail?.url ? await asDataUrl(x.thumbnail.url, 2_000_000).catch(() => '') : '',
  })))
  return { items, more: j.continuation || '' }
}

/** One page of a design as a PNG picture (free accounts get regular quality, no see-through background). */
async function exportPng({ business, design, page = 1, width }) {
  const format = { type: 'png', pages: [Math.max(1, Number(page) || 1)], ...(width ? { width: Math.max(40, Math.min(4000, Math.round(width))) } : {}) }
  const job = await waitJob(business, '/exports/', await call(business, '/exports', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ design_id: design, format }) }))
  if (!job.urls?.[0]) throw new Error('Canva didn’t send the picture back.')
  return asDataUrl(job.urls[0])
}

/**
 * Sends a picture to the owner's Canva and makes a design the same size with it, ready to edit.
 * Returns the design's id and the link that opens it in Canva.
 */
async function send({ business, image, title, width, height }) {
  const m = /^data:(image\/(png|jpeg));base64,(.+)$/.exec(image || '')
  if (!m) throw new Error('Only PNG or JPG pictures can be sent to Canva.')
  const name = String(title || 'From AI Business Hub').replace(/[^\x20-\x7E]/g, '').trim().slice(0, 50) || 'From AI Business Hub'
  const up = await call(business, '/asset-uploads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream', 'Asset-Upload-Metadata': JSON.stringify({ name_base64: Buffer.from(name).toString('base64') }) },
    body: Buffer.from(m[3], 'base64'),
  })
  const job = await waitJob(business, '/asset-uploads/', up)
  const w = Math.max(40, Math.min(8000, Math.round(width || 1080)))
  const h = Math.max(40, Math.min(8000, Math.round(height || 1080)))
  const d = await call(business, '/designs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'type_and_asset', design_type: { type: 'custom', width: w, height: h }, asset_id: job.asset.id, title: String(title || name).slice(0, 255) }) })
  return { id: d.design.id, edit: d.design.urls?.edit_url || '' }
}

/** A fresh, empty Canva design of the right size, for starting from scratch in Canva. */
async function blank({ business, title, width, height }) {
  const w = Math.max(40, Math.min(8000, Math.round(width || 1080)))
  const h = Math.max(40, Math.min(8000, Math.round(height || 1080)))
  const d = await call(business, '/designs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'type_and_asset', design_type: { type: 'custom', width: w, height: h }, title: String(title || 'New design').slice(0, 255) }) })
  return { id: d.design.id, edit: d.design.urls?.edit_url || '' }
}

module.exports = { status, connect, forget, designs, exportPng, send, blank }
