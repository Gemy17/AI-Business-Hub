// Online accounts, teams and shared Hub data: one Supabase Edge Function.
// Deploy with "Verify JWT" OFF: the Hub sends its own sign-in key with each call.
// Every read and write is limited to the business the signed-in person belongs to.
// No AI service is called here.
import { createClient } from 'npm:@supabase/supabase-js@2'

function serverKey() {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (legacy) return legacy
  try { const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}'); return keys.default ?? Object.values(keys)[0] } catch { return '' }
}
const db = createClient(Deno.env.get('SUPABASE_URL')!, serverKey() as string, { auth: { persistSession: false } })

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
class HttpError extends Error { constructor(public status: number, msg: string, public code = '') { super(msg) } }
const fail = (status: number, msg: string, code = ''): never => { throw new HttpError(status, msg, code) }
const clean = (s: unknown, max = 200) => String(s ?? '').replace(/\u0000/g, '').trim().slice(0, max)
/** Runs a query and stops on a database error, so a failure is never mistaken for "nothing there". */
async function q<T = any>(p: PromiseLike<{ data: T; error: any }>): Promise<T> {
  const { data, error } = await p
  if (error) { console.error(error); throw error }
  return data
}

// ---------- passwords, keys and codes ----------
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b as ArrayBuffer)].map((x) => x.toString(16).padStart(2, '0')).join('')
const random = (n: number) => hex(crypto.getRandomValues(new Uint8Array(n)))
const sha = async (s: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))
async function pwHash(password: string, salt: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 310_000 }, key, 256))
}
function same(a: string, b: string) {
  if (a.length !== b.length) return false
  let d = 0
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return d === 0
}
// No letters or numbers that look alike (0/O, 1/I/L).
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
function newCode() {
  let out = ''
  while (out.length < 8) { const n = crypto.getRandomValues(new Uint8Array(1))[0]; if (n < 248) out += LETTERS[n % 31] }
  return out
}

/** Counts this try and stops after too many in 15 minutes. Counted first, so many tries at once can't slip past. */
async function limit(who: string, max: number) {
  const since = new Date(Date.now() - 15 * 60_000).toISOString()
  await q(db.from('hub_attempts').insert({ who }))
  const { count, error } = await db.from('hub_attempts').select('*', { count: 'exact', head: true }).eq('who', who).gte('at', since)
  if (error) throw error
  if ((count ?? 0) > max) fail(429, 'Too many tries. Wait 15 minutes and try again.')
  if (Math.random() < 0.05) await db.from('hub_attempts').delete().lt('at', since)
}
const clearTries = (who: string) => db.from('hub_attempts').delete().eq('who', who)

// ---------- who is asking ----------
type Account = { id: string; email: string; name: string; pw_salt: string; pw_hash: string }
type Member = { account_id: string; business_id: string; role: 'owner' | 'member'; seen_at: string }

async function accountOf(token: unknown): Promise<Account> {
  const t = clean(token, 100)
  const s = t ? await q(db.from('hub_sessions').select('account_id').eq('token_hash', await sha(t)).maybeSingle()) : null
  const a = s && await q(db.from('hub_accounts').select('*').eq('id', s.account_id).maybeSingle())
  return a ?? fail(401, 'Please log in again.', 'SIGNED_OUT')
}
const memberOf = (id: string) => q<Member | null>(db.from('hub_members').select('*').eq('account_id', id).maybeSingle())
async function needMember(a: Account): Promise<Member> { return (await memberOf(a.id)) ?? fail(403, 'You’re not in a team right now.', 'NO_TEAM') }
async function needOwner(a: Account): Promise<Member> {
  const m = await needMember(a)
  return m.role === 'owner' ? m : fail(403, 'Only the business owner can do that.')
}
async function newSession(accountId: string) {
  const token = random(32)
  await q(db.from('hub_sessions').insert({ token_hash: await sha(token), account_id: accountId }))
  return token
}
async function describe(a: Account) {
  const m = await memberOf(a.id)
  const b = m && await q(db.from('hub_businesses').select('id, name').eq('id', m.business_id).single())
  return { account: { id: a.id, email: a.email, name: a.name }, team: m && b ? { businessId: b.id, businessName: b.name, role: m.role } : null }
}

const TOOL_SECRETS = [
  { doc: 'abh-support-ai/all', table: 'bots', prefix: 'sk_' },
  { doc: 'abh-tutorial-ai/all', table: 'tutorial_sites', prefix: 'ts_' },
  { doc: 'abh-visitor-pulse/all', table: 'pulse_sites', prefix: 'vs_' },
]
/** Someone left: change the tools' private keys, so a copy of the old ones on their computer opens nothing. */
async function changeKeys(businessId: string) {
  for (const t of TOOL_SECRETS) {
    for (let i = 0; i < 4; i++) {
      const d = await q(db.from('hub_docs').select('value, version').eq('business_id', businessId).eq('key', t.doc).maybeSingle())
      const old = d?.value?.secret
      if (!d || !old) break
      const next = t.prefix + random(24)
      const saved = await q(db.from('hub_docs').update({ value: { ...d.value, secret: next }, version: d.version + 1, updated_at: new Date().toISOString() })
        .eq('business_id', businessId).eq('key', t.doc).eq('version', d.version).select('key'))
      if (!saved?.length) continue // someone saved at the same moment: read it again
      const { error } = await db.from(t.table).update({ owner_secret: next }).eq('owner_secret', old)
      // Couldn't change it: put the old one back, so the tool keeps working for the owner.
      if (error) { console.error(error); await db.from('hub_docs').update({ value: d.value, version: d.version + 2 }).eq('business_id', businessId).eq('key', t.doc).eq('version', d.version + 1) }
      break
    }
  }
}

const MAX_DOC = 6_000_000
const KEY = /^abh-[a-z-]{2,30}\/[A-Za-z]{2,40}$/

async function handle(a: string, p: any, ip: string): Promise<unknown> {
  // ---------- accounts ----------
  if (a === 'account.signup') {
    const email = clean(p.email).toLowerCase(), name = clean(p.name, 80), password = String(p.password ?? '')
    if (!/^\S+@\S+\.\S+$/.test(email)) fail(400, 'That email doesn’t look right')
    if (name.length < 2) fail(400, 'Please enter your name')
    if (password.length < 8 || password.length > 200) fail(400, 'Use at least 8 characters for the password')
    await limit('signup:' + ip, 20)
    const salt = random(16)
    const { data, error } = await db.from('hub_accounts').insert({ email, name, pw_salt: salt, pw_hash: await pwHash(password, salt) }).select('*').single()
    if (error?.code === '23505') fail(409, 'That email already has an account. Log in instead.', 'EXISTS')
    if (error) throw error
    return { token: await newSession(data.id), ...(await describe(data)) }
  }
  if (a === 'account.login') {
    const email = clean(p.email).toLowerCase()
    await limit('login:' + ip, 60)
    await limit('login:' + email, 10)
    const acc = await q<Account | null>(db.from('hub_accounts').select('*').eq('email', email).maybeSingle())
    const got = await pwHash(String(p.password ?? '').slice(0, 200), acc?.pw_salt ?? 'nobody')
    if (!acc || !same(got, acc.pw_hash)) return fail(401, 'Email or password is incorrect', 'WRONG')
    await clearTries('login:' + email)
    return { token: await newSession(acc.id), ...(await describe(acc)) }
  }

  const me = await accountOf(p.token)
  if (a === 'account.me') return describe(me)
  if (a === 'account.password') {
    // Used from a computer that already holds this account's key ("Forgot password?").
    const password = String(p.password ?? '')
    if (password.length < 8 || password.length > 200) fail(400, 'Use at least 8 characters')
    const salt = random(16)
    await q(db.from('hub_accounts').update({ pw_salt: salt, pw_hash: await pwHash(password, salt) }).eq('id', me.id))
    await q(db.from('hub_sessions').delete().eq('account_id', me.id).neq('token_hash', await sha(clean(p.token, 100))))
    return { ok: true }
  }
  if (a === 'account.delete') {
    // An owner's business (and everyone's access to it) goes with them, through "on delete cascade".
    const m = await memberOf(me.id)
    await q(db.from('hub_accounts').delete().eq('id', me.id))
    if (m?.role === 'member') await changeKeys(m.business_id)
    return { ok: true }
  }

  // ---------- the business and its team ----------
  if (a === 'business.create') {
    const id = clean(p.id, 40), name = clean(p.name, 120)
    if (!/^[\w-]{4,40}$/.test(id)) fail(400, 'Something went wrong with this business. Please try again.')
    const m = await memberOf(me.id)
    if (m && m.business_id !== id) fail(409, 'You’re already in a team.')
    if (!m) {
      const { error } = await db.from('hub_businesses').insert({ id, name, owner_id: me.id })
      if (error) {
        const b = error.code === '23505' ? await q(db.from('hub_businesses').select('owner_id').eq('id', id).maybeSingle()) : null
        if (b?.owner_id !== me.id) fail(409, 'This business is already online under another account.')
      }
      await q(db.from('hub_members').insert({ account_id: me.id, business_id: id, role: 'owner' }))
    }
    return describe(me)
  }
  if (a === 'team.join') {
    await limit('join:' + me.id, 10)
    await limit('join:' + ip, 30)
    if (await memberOf(me.id)) fail(409, 'You’re already in a team.')
    const code = clean(p.code, 40).toUpperCase().replace(/[^A-Z0-9]/g, '')
    // Deleting the code is what uses it up, so two people can never both get in with it.
    const used = await q(db.from('hub_invites').delete().eq('code', code).gt('expires_at', new Date().toISOString()).select('*'))
    const inv = used?.[0] ?? fail(404, 'That code didn’t work. Check it, or ask for a new one.', 'BAD_CODE')
    const { error } = await db.from('hub_members').insert({ account_id: me.id, business_id: inv.business_id, role: 'member' })
    if (error) { await db.from('hub_invites').insert(inv); throw error }
    return describe(me)
  }
  const m = await needMember(me)
  const biz = m.business_id
  if (a === 'team.list') {
    const rows = await q<any[]>(db.from('hub_members').select('account_id, role, joined_at, seen_at').eq('business_id', biz).order('joined_at'))
    const people = await q<any[]>(db.from('hub_accounts').select('id, name, email').in('id', rows.map((r) => r.account_id)))
    const invites = m.role === 'owner' ? await q<any[]>(db.from('hub_invites').select('code, expires_at').eq('business_id', biz).gt('expires_at', new Date().toISOString()).order('created_at', { ascending: false })) : []
    return { role: m.role, invites, members: rows.map((r) => ({ ...people.find((x) => x.id === r.account_id), role: r.role, joined_at: r.joined_at, seen_at: r.seen_at })) }
  }
  if (a === 'team.invite') {
    await needOwner(me)
    await limit('invite:' + me.id, 30)
    const inv = { code: newCode(), business_id: biz, expires_at: new Date(Date.now() + 7 * 86_400_000).toISOString() }
    await q(db.from('hub_invites').insert(inv))
    return { code: inv.code, expires_at: inv.expires_at }
  }
  if (a === 'team.cancel') {
    await needOwner(me)
    await q(db.from('hub_invites').delete().eq('business_id', biz).eq('code', clean(p.code, 20)))
    return { ok: true }
  }
  if (a === 'team.remove') {
    await needOwner(me)
    const gone = await q<any[]>(db.from('hub_members').delete().eq('business_id', biz).eq('account_id', clean(p.id, 40)).eq('role', 'member').select('account_id'))
    if (gone?.length) await changeKeys(biz)
    return { ok: true }
  }
  if (a === 'team.leave') {
    if (m.role === 'owner') fail(400, 'You own this business, so you can’t leave it.')
    await q(db.from('hub_members').delete().eq('account_id', me.id).eq('business_id', biz))
    await changeKeys(biz)
    return { ok: true }
  }

  // ---------- shared data ----------
  if (a === 'sync.pull') {
    if (p.businessId !== biz) fail(403, 'You’re not in this team any more.', 'NO_TEAM')
    if (Date.now() - new Date(m.seen_at).getTime() > 60_000) await db.from('hub_members').update({ seen_at: new Date().toISOString() }).eq('account_id', me.id)
    const have = p.versions && typeof p.versions === 'object' ? p.versions : {}
    const list = await q<{ key: string; version: number }[]>(db.from('hub_docs').select('key, version').eq('business_id', biz))
    const want = list.filter((d) => have[d.key] !== d.version).map((d) => d.key)
    const docs = want.length ? await q(db.from('hub_docs').select('key, value, version').eq('business_id', biz).in('key', want)) : []
    return { docs }
  }
  if (a === 'sync.push') {
    if (p.businessId !== biz) fail(403, 'You’re not in this team any more.', 'NO_TEAM')
    const key = clean(p.key, 80), base = Number(p.base) || 0
    if (!KEY.test(key)) fail(400, 'Unknown data')
    if (JSON.stringify(p.value ?? null).length > MAX_DOC) fail(413, 'That’s too big to share with your team.')
    const row = { value: p.value ?? null, version: base + 1, updated_at: new Date().toISOString() }
    // Only saved if nobody else saved since this computer last looked. Otherwise it gets the newer copy to combine.
    let saved = false
    if (base) saved = !!(await q<any[]>(db.from('hub_docs').update(row).eq('business_id', biz).eq('key', key).eq('version', base).select('key')))?.length
    else {
      const { error } = await db.from('hub_docs').insert({ business_id: biz, key, ...row })
      if (error && error.code !== '23505') throw error
      saved = !error
    }
    if (saved) {
      if (key === 'abh-store/business' && p.value?.name) await db.from('hub_businesses').update({ name: clean(p.value.name, 120) }).eq('id', biz)
      return { version: base + 1 }
    }
    return { conflict: await q(db.from('hub_docs').select('key, value, version').eq('business_id', biz).eq('key', key).maybeSingle()) }
  }
  // Jobs only one computer should do (post this to Facebook, plan this week), however many Hubs are open.
  if (a === 'job.claim') {
    const key = clean(p.key, 120)
    await db.from('hub_jobs').delete().eq('business_id', biz).eq('key', key).eq('done', false).lt('at', new Date(Date.now() - 10 * 60_000).toISOString())
    const { error } = await db.from('hub_jobs').insert({ business_id: biz, key })
    if (error && error.code !== '23505') throw error
    return { yours: !error }
  }
  if (a === 'job.finish') {
    const row = db.from('hub_jobs')
    const key = clean(p.key, 120)
    if (p.ok) await q(row.update({ done: true }).eq('business_id', biz).eq('key', key))
    else await q(row.delete().eq('business_id', biz).eq('key', key))
    return { ok: true }
  }
  return fail(400, 'Unknown action')
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const p = await req.json().catch(() => ({}))
    const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown'
    return json(await handle(clean(p.action, 40), p, ip))
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message, code: e.code }, e.status)
    console.error(e)
    return json({ error: 'Something went wrong. Please try again.' }, 500)
  }
})
