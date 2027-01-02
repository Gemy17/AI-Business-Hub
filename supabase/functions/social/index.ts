// Marketing AI social linking backend: one Supabase Edge Function.
// Deploy with "Verify JWT" OFF. It never calls any AI service.
//
// Why it exists: Facebook/Instagram, Google (Business Profile and YouTube), X, Reddit and TikTok each need a
// developer app. Those apps have secrets that must not sit inside the desktop app or the public repo. This
// function keeps the secrets (as Supabase secrets) and swaps a sign-in code for the account's tokens. The tokens
// are sent back to the Hub on that business's own computer and stored there, encrypted. Nothing is saved here,
// apart from pictures uploaded for Instagram and Google posts (they need a public web address for the picture).
//
// Secrets to set (Project settings -> Edge Functions -> Secrets), only for the platforms that are ready:
//   META_APP_ID, META_APP_SECRET               Facebook Pages + Instagram (one Meta app)
//   GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET     Google Business Profile + YouTube (one Google Cloud app)
//   X_CLIENT_ID, X_CLIENT_SECRET               X (Twitter)
//   REDDIT_CLIENT_ID                           Reddit ("installed app", no secret)
//   TIKTOK_CLIENT_KEY, TIKTOK_CLIENT_SECRET    TikTok
//   CANVA_CLIENT_ID, CANVA_CLIENT_SECRET       Canva (Hub-wide: Settings -> Linked accounts, used by every tool)
//   SOCIAL_REDIRECT (optional)                 the redirect address registered in every app
//                                              (default http://127.0.0.1:53682/callback; Meta uses its own)
const env = (k: string) => Deno.env.get(k) ?? ''
const REDIRECT = env('SOCIAL_REDIRECT') || 'http://127.0.0.1:53682/callback'
// Canva won't approve an app that sends people back to an address on their own computer. So Canva sends them to this
// function's /callback, which passes them straight on to the Hub on their computer.
const CANVA_REDIRECT = env('CANVA_REDIRECT') || `${env('SUPABASE_URL')}/functions/v1/social/callback`
const META_REDIRECT = 'https://www.facebook.com/connect/login_success.html'
const GRAPH = 'https://graph.facebook.com/v21.0'
const UA = 'AIBusinessHub/1.0 (marketing tool)'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
class HttpError extends Error { constructor(public status: number, msg: string) { super(msg) } }
const fail = (status: number, msg: string): never => { throw new HttpError(status, msg) }

async function call(url: string, init: RequestInit = {}) {
  const r = await fetch(url, { ...init, headers: { 'User-Agent': UA, ...(init.headers || {}) } })
  const text = await r.text()
  let body: any = {}
  try { body = JSON.parse(text) } catch { body = { raw: text.slice(0, 300) } }
  if (!r.ok) fail(400, body?.error?.message || body?.error_description || body?.message || body?.detail || (typeof body?.error === 'string' ? body.error : '') || `Request failed (${r.status})`)
  return body
}
const form = (o: Record<string, string>) => new URLSearchParams(o).toString()

function config() {
  const c: Record<string, unknown> = {}
  if (env('META_APP_ID') && env('META_APP_SECRET')) c.facebook = {
    authorize: 'https://www.facebook.com/v21.0/dialog/oauth', clientId: env('META_APP_ID'), redirect: META_REDIRECT, pkce: false,
    scope: 'pages_show_list,pages_manage_posts,pages_read_engagement,business_management,instagram_basic,instagram_content_publish',
  }
  if (env('GOOGLE_CLIENT_ID') && env('GOOGLE_CLIENT_SECRET')) {
    const g = { authorize: 'https://accounts.google.com/o/oauth2/v2/auth', clientId: env('GOOGLE_CLIENT_ID'), redirect: REDIRECT, pkce: true, extra: { access_type: 'offline', prompt: 'select_account consent' } }
    c.google = { ...g, scope: 'https://www.googleapis.com/auth/business.manage' }
    c.youtube = { ...g, scope: 'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly' }
  }
  if (env('X_CLIENT_ID')) c.x = { authorize: 'https://x.com/i/oauth2/authorize', clientId: env('X_CLIENT_ID'), redirect: REDIRECT, pkce: true, scope: 'tweet.read tweet.write users.read media.write offline.access' }
  if (env('REDDIT_CLIENT_ID')) c.reddit = { authorize: 'https://www.reddit.com/api/v1/authorize', clientId: env('REDDIT_CLIENT_ID'), redirect: REDIRECT, pkce: false, scope: 'identity submit', extra: { duration: 'permanent' } }
  if (env('TIKTOK_CLIENT_KEY') && env('TIKTOK_CLIENT_SECRET')) c.tiktok = { authorize: 'https://www.tiktok.com/v2/auth/authorize/', clientId: env('TIKTOK_CLIENT_KEY'), clientParam: 'client_key', scopeSep: ',', redirect: REDIRECT, pkce: true, scope: 'user.info.basic,video.publish' }
  if (env('CANVA_CLIENT_ID') && env('CANVA_CLIENT_SECRET')) c.canva = {
    authorize: 'https://www.canva.com/api/oauth/authorize', clientId: env('CANVA_CLIENT_ID'), redirect: CANVA_REDIRECT, pkce: true,
    scope: 'profile:read design:meta:read design:content:read design:content:write asset:read asset:write',
  }
  return c
}

// Canva's token calls send the app's id and secret as a Basic header. Refresh tokens work once; each refresh gives a new one.
const canvaBasic = () => ({ Authorization: 'Basic ' + btoa(`${env('CANVA_CLIENT_ID')}:${env('CANVA_CLIENT_SECRET')}`), 'Content-Type': 'application/x-www-form-urlencoded' })

const expiry = (s: unknown) => (Number(s) > 0 ? Date.now() + Number(s) * 1000 - 60_000 : 0)

async function exchange(p: string, code: string, verifier: string) {
  if (!code) fail(400, 'No sign-in code')
  switch (p) {
    case 'facebook':
    case 'instagram': {
      const short = await call(`${GRAPH}/oauth/access_token?${form({ client_id: env('META_APP_ID'), client_secret: env('META_APP_SECRET'), redirect_uri: META_REDIRECT, code })}`)
      const long = await call(`${GRAPH}/oauth/access_token?${form({ grant_type: 'fb_exchange_token', client_id: env('META_APP_ID'), client_secret: env('META_APP_SECRET'), fb_exchange_token: short.access_token })}`)
      const me = await call(`${GRAPH}/me?fields=name&access_token=${long.access_token}`)
      const pages = await call(`${GRAPH}/me/accounts?fields=id,name,access_token,instagram_business_account{id,username}&limit=50&access_token=${long.access_token}`)
      // Page tokens made from a long-lived user token don't expire.
      return { name: me.name, pages: (pages.data || []).map((x: any) => ({ id: x.id, name: x.name, token: x.access_token, ig: x.instagram_business_account ? { id: x.instagram_business_account.id, username: x.instagram_business_account.username } : null })) }
    }
    case 'google':
    case 'youtube': {
      const t = await call('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form({ code, client_id: env('GOOGLE_CLIENT_ID'), client_secret: env('GOOGLE_CLIENT_SECRET'), redirect_uri: REDIRECT, grant_type: 'authorization_code', code_verifier: verifier }) })
      const auth = { Authorization: `Bearer ${t.access_token}` }
      if (p === 'youtube') {
        // Google lets people untick permissions one by one.
        if (!String(t.scope || '').includes('youtube.upload')) fail(400, 'Google wasn’t given permission to upload videos. Link again and tick every box.')
        const ch = await call('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true', { headers: auth })
        const c0 = ch.items?.[0]
        if (!c0) fail(400, 'This Google account has no YouTube channel yet. Make one on YouTube, then link again.')
        return { access: t.access_token, refresh: t.refresh_token, expires: expiry(t.expires_in), name: c0.snippet?.title || 'YouTube channel', channel: c0.id }
      }
      const accts = await call('https://mybusinessaccountmanagement.googleapis.com/v1/accounts', { headers: auth })
      const locations: { id: string; name: string }[] = []
      for (const a of (accts.accounts || []).slice(0, 5)) {
        try {
          const l = await call(`https://mybusinessbusinessinformation.googleapis.com/v1/${a.name}/locations?readMask=name,title&pageSize=100`, { headers: auth })
          for (const x of l.locations || []) locations.push({ id: `${a.name}/${x.name}`, name: x.title })
        } catch { /* an account with no locations */ }
      }
      return { access: t.access_token, refresh: t.refresh_token, expires: expiry(t.expires_in), name: locations[0]?.name || 'Google Business Profile', locations }
    }
    case 'x': {
      const basic = env('X_CLIENT_SECRET') ? { Authorization: 'Basic ' + btoa(`${env('X_CLIENT_ID')}:${env('X_CLIENT_SECRET')}`) } : {}
      const t = await call('https://api.x.com/2/oauth2/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...basic }, body: form({ code, grant_type: 'authorization_code', client_id: env('X_CLIENT_ID'), redirect_uri: REDIRECT, code_verifier: verifier }) })
      const me = await call('https://api.x.com/2/users/me', { headers: { Authorization: `Bearer ${t.access_token}` } })
      return { access: t.access_token, refresh: t.refresh_token, expires: expiry(t.expires_in), name: '@' + me.data?.username }
    }
    case 'reddit': {
      const t = await call('https://www.reddit.com/api/v1/access_token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: 'Basic ' + btoa(`${env('REDDIT_CLIENT_ID')}:`) }, body: form({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT }) })
      const me = await call('https://oauth.reddit.com/api/v1/me', { headers: { Authorization: `Bearer ${t.access_token}` } })
      return { access: t.access_token, refresh: t.refresh_token, expires: expiry(t.expires_in), name: 'u/' + me.name }
    }
    case 'tiktok': {
      const t = await call('https://open.tiktokapis.com/v2/oauth/token/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form({ client_key: env('TIKTOK_CLIENT_KEY'), client_secret: env('TIKTOK_CLIENT_SECRET'), code, grant_type: 'authorization_code', redirect_uri: REDIRECT, code_verifier: verifier }) })
      let name = 'TikTok account'
      try { const u = await call('https://open.tiktokapis.com/v2/user/info/?fields=display_name', { headers: { Authorization: `Bearer ${t.access_token}` } }); name = u.data?.user?.display_name || name } catch { /* name is optional */ }
      return { access: t.access_token, refresh: t.refresh_token, expires: expiry(t.expires_in), name }
    }
    case 'canva': {
      const t = await call('https://api.canva.com/rest/v1/oauth/token', { method: 'POST', headers: canvaBasic(), body: form({ grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri: CANVA_REDIRECT }) })
      let name = 'Canva account'
      try { const u = await call('https://api.canva.com/rest/v1/users/me/profile', { headers: { Authorization: `Bearer ${t.access_token}` } }); name = u.profile?.display_name || name } catch { /* the name is optional */ }
      return { access: t.access_token, refresh: t.refresh_token, expires: expiry(t.expires_in), name }
    }
  }
  return fail(400, 'Unknown platform')
}

async function refresh(p: string, token: string) {
  if (!token) fail(400, 'No refresh token')
  switch (p) {
    case 'google':
    case 'youtube': {
      const t = await call('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form({ refresh_token: token, client_id: env('GOOGLE_CLIENT_ID'), client_secret: env('GOOGLE_CLIENT_SECRET'), grant_type: 'refresh_token' }) })
      return { access: t.access_token, refresh: t.refresh_token || token, expires: expiry(t.expires_in) }
    }
    case 'x': {
      const basic = env('X_CLIENT_SECRET') ? { Authorization: 'Basic ' + btoa(`${env('X_CLIENT_ID')}:${env('X_CLIENT_SECRET')}`) } : {}
      const t = await call('https://api.x.com/2/oauth2/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...basic }, body: form({ refresh_token: token, grant_type: 'refresh_token', client_id: env('X_CLIENT_ID') }) })
      return { access: t.access_token, refresh: t.refresh_token || token, expires: expiry(t.expires_in) }
    }
    case 'reddit': {
      const t = await call('https://www.reddit.com/api/v1/access_token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: 'Basic ' + btoa(`${env('REDDIT_CLIENT_ID')}:`) }, body: form({ grant_type: 'refresh_token', refresh_token: token }) })
      return { access: t.access_token, refresh: token, expires: expiry(t.expires_in) }
    }
    case 'tiktok': {
      const t = await call('https://open.tiktokapis.com/v2/oauth/token/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form({ client_key: env('TIKTOK_CLIENT_KEY'), client_secret: env('TIKTOK_CLIENT_SECRET'), grant_type: 'refresh_token', refresh_token: token }) })
      return { access: t.access_token, refresh: t.refresh_token || token, expires: expiry(t.expires_in) }
    }
    case 'canva': {
      const t = await call('https://api.canva.com/rest/v1/oauth/token', { method: 'POST', headers: canvaBasic(), body: form({ grant_type: 'refresh_token', refresh_token: token }) })
      return { access: t.access_token, refresh: t.refresh_token || token, expires: expiry(t.expires_in) }
    }
  }
  return fail(400, 'This platform doesn’t refresh')
}

// Instagram and Google need the picture at a public web address. Stored in a public bucket, named at random.
// Only for callers holding a real Instagram (Facebook Page) or Google token, so the bucket can't be used as a free image host.
async function canUpload(platform: string, token: string) {
  if (!token) return false
  const r = platform === 'instagram'
    ? await fetch(`https://graph.facebook.com/v21.0/me?fields=id&access_token=${encodeURIComponent(token)}`)
    : platform === 'google' ? await fetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(token)}`) : null
  return !!r?.ok
}

async function upload(dataUrl: string, platform: string, token: string) {
  if (!(await canUpload(platform, token))) fail(401, 'Link the account again, then try once more')
  const m = /^data:(image\/(png|jpeg));base64,(.+)$/.exec(dataUrl || '')
  if (!m) fail(400, 'Only PNG or JPEG pictures')
  const bytes = Uint8Array.from(atob(m![3]), (c) => c.charCodeAt(0))
  if (bytes.length > 8_000_000) fail(400, 'Picture too large (8 MB max)')
  const url = env('SUPABASE_URL')
  let key = env('SUPABASE_SERVICE_ROLE_KEY')
  if (!key) { try { const k = JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}'); key = k.default ?? Object.values(k)[0] } catch { /* none */ } }
  const auth = { Authorization: `Bearer ${key}`, apikey: key }
  await fetch(`${url}/storage/v1/bucket`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ id: 'marketing-media', name: 'marketing-media', public: true }) }).catch(() => {})
  const name = `${crypto.randomUUID()}.${m![2] === 'png' ? 'png' : 'jpg'}`
  const r = await fetch(`${url}/storage/v1/object/marketing-media/${name}`, { method: 'POST', headers: { ...auth, 'Content-Type': m![1] }, body: bytes })
  if (!r.ok) fail(500, 'Could not store the picture')
  return { url: `${url}/storage/v1/object/public/marketing-media/${name}` }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const at = new URL(req.url)
  if (req.method === 'GET' && at.pathname.endsWith('/callback')) return new Response(null, { status: 302, headers: { Location: REDIRECT + at.search, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } })
  try {
    const body = req.method === 'POST' ? await req.json().catch(() => ({})) : {}
    const op = String(body.op || new URL(req.url).searchParams.get('op') || '')
    if (op === 'config') return json({ platforms: config() })
    if (op === 'exchange') return json(await exchange(String(body.platform), String(body.code || ''), String(body.verifier || '')))
    if (op === 'refresh') return json(await refresh(String(body.platform), String(body.refresh || '')))
    if (op === 'upload') return json(await upload(String(body.image || ''), String(body.platform || ''), String(body.token || '')))
    return fail(400, 'Unknown request')
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500
    return json({ error: (e as Error).message || 'Something went wrong' }, status)
  }
})
