import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion, useAnimationControls } from 'framer-motion'
import { ArrowLeft } from 'lucide-react'
import { TitleBar } from '@/components/TitleBar'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { toast } from '@/components/ui/Toast'
import { useStore } from '@/lib/store'
import { clearToolDataForNewAccount } from '@/lib/wipe'

function AuthLayout({ title, sub, children, footer }: { title: string; sub: string; children: React.ReactNode; footer: React.ReactNode }) {
  const nav = useNavigate()
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="relative flex min-h-full flex-col">
      <TitleBar>
        <button onClick={() => nav('/welcome')} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-muted hover:bg-subtle hover:text-ink"><ArrowLeft className="h-4 w-4" /> Back</button>
      </TitleBar>
      <main className="flex flex-1 items-center justify-center px-6 pb-10 pt-[80px]">
        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }} className="w-full max-w-[380px]">
          <h1 className="h1">{title}</h1>
          <p className="mt-2 text-[15px] text-muted">{sub}</p>
          <div className="mt-8">{children}</div>
          <p className="mt-8 text-center text-[14px] text-muted">{footer}</p>
        </motion.div>
      </main>
    </motion.div>
  )
}

export function SignUp() {
  const signUp = useStore((s) => s.signUp)
  const existing = useStore((s) => s.account?.user.email)
  const hasBusiness = useStore((s) => !!s.business)
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(false)
  // Someone else's account is already on this computer: a new one starts fresh, so check first.
  const [warned, setWarned] = useState(false)
  const other = !!existing && hasBusiness && form.email.trim().toLowerCase() !== existing

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const er: Record<string, string> = {}
    if (form.name.trim().length < 2) er.name = 'Please enter your name'
    if (!/^\S+@\S+\.\S+$/.test(form.email)) er.email = 'That email doesn’t look right'
    if (form.password.length < 8) er.password = 'Use at least 8 characters'
    setErrors(er)
    if (Object.keys(er).length) return
    if (other && !warned) { setWarned(true); return }
    setLoading(true)
    setTimeout(() => {
      signUp(form.name.trim(), form.email, form.password, other)
      // The last business's tools, sign-ins and answers go, so this business's tools never see them.
      if (other) { clearToolDataForNewAccount(); return }
      toast.success('Account created')
    }, 700)
  }

  return (
    <AuthLayout title="Create your account" sub="Takes about two minutes. Your details are saved on this computer." footer={<>Already have an account? <Link to="/login" className="font-medium text-ink underline-offset-4 hover:underline">Log in</Link></>}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Input label="Your name" autoComplete="name" placeholder="Jordan Smith" value={form.name} error={errors.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <Input label="Email" type="email" autoComplete="email" placeholder="you@yourbusiness.com.au" value={form.email} error={errors.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <Input label="Password" type="password" autoComplete="new-password" placeholder="At least 8 characters" value={form.password} error={errors.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        {other && warned && (
          <p className="rounded-xl bg-bad/10 px-4 py-3 text-[13.5px] leading-relaxed text-bad">This computer already has a Hub for <b>{existing}</b>. A new account starts fresh: that business and its tools are removed from this computer. To keep it, <Link to="/login" className="font-semibold underline">log in</Link> instead.</p>
        )}
        <Button type="submit" size="lg" full loading={loading} className="!mt-6">{other && warned ? 'Start fresh with a new account' : 'Create account'}</Button>
      </form>
      <p className="mt-4 text-center text-[12.5px] leading-relaxed text-faint">By continuing you agree to our Terms and Privacy Policy.</p>
    </AuthLayout>
  )
}

export function LogIn() {
  const logIn = useStore((s) => s.logIn)
  const resetPassword = useStore((s) => s.resetPassword)
  const hasAccount = useStore((s) => !!s.account)
  const [forgot, setForgot] = useState(false)
  const [newPw, setNewPw] = useState('')
  const [form, setForm] = useState({ email: useStore.getState().account?.user.email ?? '', password: '' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const shake = useAnimationControls()

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setTimeout(() => {
      setLoading(false)
      if (logIn(form.email, form.password)) toast.success('Welcome back')
      else {
        setError(hasAccount ? 'Email or password is incorrect' : 'No account on this device yet. Create one first.')
        shake.start({ x: [0, -8, 8, -5, 5, 0], transition: { duration: 0.4 } })
      }
    }, 600)
  }

  const reset = (e: React.FormEvent) => {
    e.preventDefault()
    if (newPw.length < 8) { setError('Use at least 8 characters'); return }
    if (!resetPassword(form.email, newPw)) { setError(hasAccount ? 'That isn’t the email this computer’s account uses.' : 'No account on this device yet. Create one first.'); return }
    setForgot(false); setNewPw(''); setForm({ ...form, password: '' }); setError('')
    toast.success('Password changed. Log in with the new one.')
  }

  if (forgot) return (
    <AuthLayout title="Choose a new password" sub="Your account is saved on this computer. Type its email and a new password." footer={<button onClick={() => { setForgot(false); setError('') }} className="font-medium text-ink underline-offset-4 hover:underline">Back to log in</button>}>
      <form onSubmit={reset} className="space-y-4" noValidate>
        <Input label="Email" type="email" autoComplete="email" value={form.email} onChange={(e) => { setForm({ ...form, email: e.target.value }); setError('') }} />
        <Input label="New password" type="password" autoComplete="new-password" placeholder="At least 8 characters" value={newPw} error={error} onChange={(e) => { setNewPw(e.target.value); setError('') }} />
        <Button type="submit" size="lg" full>Save new password</Button>
      </form>
    </AuthLayout>
  )

  return (
    <AuthLayout title="Welcome back" sub="Log in to your business hub." footer={<>New here? <Link to="/signup" className="font-medium text-ink underline-offset-4 hover:underline">Create an account</Link></>}>
      <motion.form animate={shake} onSubmit={submit} className="space-y-4" noValidate>
        <Input label="Email" type="email" autoComplete="email" value={form.email} onChange={(e) => { setForm({ ...form, email: e.target.value }); setError('') }} />
        <Input label="Password" type="password" autoComplete="current-password" value={form.password} error={error} onChange={(e) => { setForm({ ...form, password: e.target.value }); setError('') }} />
        <Button type="submit" size="lg" full loading={loading}>Log in</Button>
        {hasAccount && <button type="button" onClick={() => { setForgot(true); setError('') }} className="block w-full text-center text-[13.5px] font-medium text-muted hover:text-ink">Forgot password?</button>}
      </motion.form>
    </AuthLayout>
  )
}
