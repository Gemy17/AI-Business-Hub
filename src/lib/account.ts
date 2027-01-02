import { hash, passwordFits, useStore, initial, type TeamRef } from './store'
import { TeamError, openTeam, syncNow, teamApi } from './sync'
import { clearToolDataForNewAccount, wipeEverything } from './wipe'

/* Signing up and in. Accounts are online, so the same one works on any computer. */

interface Online { token: string; account: { id: string; email: string; name: string }; team: TeamRef | null }

export async function signUpOnline(name: string, email: string, password: string, fresh: boolean) {
  const last = useStore.getState().business?.id
  const r = await teamApi<Online>('account.signup', { name, email, password, token: undefined })
  useStore.getState().signUp(name, email, password, fresh, { id: r.account.id, token: r.token })
  if (fresh) await clearToolDataForNewAccount(last)
}

/** True when signing in as this person would replace a different business saved on this computer. */
export const wouldReplace = (email: string) => { const s = useStore.getState(); return !!s.business && !!s.account && s.account.user.email !== email.trim().toLowerCase() }

export async function logInAnywhere(email: string, password: string) {
  const s = useStore.getState()
  const here = passwordFits(s.account, email, password)
  // An account from before accounts were online: sign in as always, then put it online quietly.
  if (here && !s.account!.token && !s.account!.team) {
    s.logIn(email, password)
    if (s.onboarded) goOnline(password).catch(() => {})
    return
  }
  let r: Online
  try { r = await teamApi<Online>('account.login', { email, password, token: undefined }) } catch (e) {
    if (here && (e as TeamError).code === 'OFFLINE') { s.logIn(email, password); return }
    throw e
  }
  const account = { token: r.token, team: r.team ?? undefined, passwordHash: hash(password), user: { id: r.account.id, name: r.account.name, email: r.account.email, provider: 'email' as const } }
  const sameBusiness = s.account?.user.email === r.account.email && (r.team ? s.business?.id === r.team.businessId : !s.business || !s.account.team)
  if (sameBusiness) { useStore.setState({ account, signedIn: true }); syncNow(); return }
  const last = s.business?.id
  useStore.setState({ ...initial, settings: s.settings, introSeen: true, signedIn: true, account })
  if (r.team) await openTeam()
  else if (last) await clearToolDataForNewAccount(last)
}

/** Puts an older account and its business online, using the password already used on this computer. */
export async function goOnline(password: string) {
  const s = useStore.getState()
  const u = s.account?.user
  if (!u || !passwordFits(s.account, u.email, password)) throw new TeamError('That’s not the password for this account.')
  let r: Online
  try { r = await teamApi<Online>('account.signup', { name: u.name, email: u.email, password, token: undefined }) } catch (e) {
    if ((e as TeamError).code !== 'EXISTS') throw e
    r = await teamApi<Online>('account.login', { email: u.email, password, token: undefined })
  }
  if (r.team && r.team.businessId !== s.business?.id) throw new TeamError('This email already has a different business online. Log out, then log in to open it.')
  useStore.setState({ account: { ...s.account!, token: r.token, team: r.team ?? undefined, user: { ...u, id: r.account.id } } })
  // A sync may already be running from before the account was online, so run it twice.
  await syncNow()
  if (!(await syncNow())) throw new TeamError('Your account is online. Your business is still being saved, so try again in a moment.')
}

/** "Forgot password?" works on a computer this account has already been used on. */
export async function changePassword(email: string, password: string) {
  const a = useStore.getState().account
  if (a?.team && !a.token) throw new TeamError('Your password was changed on another computer. Use that one.')
  if (a?.token && a.user.email === email.trim().toLowerCase()) await teamApi('account.password', { password })
  return useStore.getState().resetPassword(email, password)
}

export async function joinTeam(code: string) {
  if (!useStore.getState().account?.team) {
    const r = await teamApi<{ team: TeamRef }>('team.join', { code })
    useStore.setState((s) => ({ account: s.account && { ...s.account, team: r.team } }))
  }
  await openTeam()
}

/**
 * "Restart sign up": clears this computer and goes back to the first screen. An account that was only just made, and
 * isn't in any business, is removed online too, so the same email can sign up again. A business online is never touched.
 */
export async function restartSignUp() {
  const s = useStore.getState()
  if (s.signedIn && !s.onboarded && s.account?.token && !s.account.team) {
    try {
      // Ask first: it may have joined a team without this computer hearing back.
      const now = await teamApi<Online>('account.me')
      if (!now.team) await teamApi('account.delete')
    } catch { /* offline, or already gone: still start again here */ }
  }
  await wipeEverything()
}
