import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion, useAnimationControls } from 'framer-motion'
import { ArrowLeft } from 'lucide-react'
import { Logo } from '@/components/Logo'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { toast } from '@/components/ui/Toast'
import { useStore } from '@/lib/store'

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" aria-hidden>
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.1A6.6 6.6 0 0 1 5.5 12c0-.73.13-1.44.34-2.1V7.06H2.18A11 11 0 0 0 1 12c0 1.77.43 3.45 1.18 4.94l3.66-2.84z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z" />
    </svg>
  )
}

function AuthLayout({ title, sub, children, footer }: { title: string; sub: string; children: React.ReactNode; footer: React.ReactNode }) {
  const nav = useNavigate()
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex min-h-full flex-col">
      <header className="flex items-center justify-between px-5 py-4">
        <button onClick={() => nav('/welcome')} className="rounded-full p-2 text-muted hover:bg-subtle hover:text-ink" aria-label="Back"><ArrowLeft className="h-5 w-5" /></button>
        <Logo />
        <span className="w-9" />
      </header>
      <main className="flex flex-1 items-start justify-center px-6 pb-10 pt-6 sm:items-center sm:pt-0">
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

function Divider() {
  return (
    <div className="my-5 flex items-center gap-3 text-[12px] font-medium uppercase tracking-wider text-faint">
      <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
    </div>
  )
}

const googleSoon = () => toast.info('Google sign-in gets switched on when we go live')

export function SignUp() {
  const signUp = useStore((s) => s.signUp)
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(false)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const er: Record<string, string> = {}
    if (form.name.trim().length < 2) er.name = 'Please enter your name'
    if (!/^\S+@\S+\.\S+$/.test(form.email)) er.email = 'That email doesn’t look right'
    if (form.password.length < 8) er.password = 'Use at least 8 characters'
    setErrors(er)
    if (Object.keys(er).length) return
    setLoading(true)
    setTimeout(() => { signUp(form.name.trim(), form.email, form.password); toast.success('Account created') }, 700)
  }

  return (
    <AuthLayout title="Create your account" sub="Takes about two minutes. No card needed." footer={<>Already have an account? <Link to="/login" className="font-medium text-ink underline-offset-4 hover:underline">Log in</Link></>}>
      <Button variant="secondary" size="lg" full onClick={googleSoon}><GoogleIcon /> Continue with Google</Button>
      <Divider />
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Input label="Your name" autoComplete="name" placeholder="Jordan Smith" value={form.name} error={errors.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <Input label="Email" type="email" autoComplete="email" placeholder="you@yourbusiness.com.au" value={form.email} error={errors.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <Input label="Password" type="password" autoComplete="new-password" placeholder="At least 8 characters" value={form.password} error={errors.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        <Button type="submit" size="lg" full loading={loading} className="!mt-6">Create account</Button>
      </form>
      <p className="mt-4 text-center text-[12.5px] leading-relaxed text-faint">By continuing you agree to our Terms and Privacy Policy.</p>
    </AuthLayout>
  )
}

export function LogIn() {
  const logIn = useStore((s) => s.logIn)
  const hasAccount = useStore((s) => !!s.account)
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

  return (
    <AuthLayout title="Welcome back" sub="Log in to your business hub." footer={<>New here? <Link to="/signup" className="font-medium text-ink underline-offset-4 hover:underline">Create an account</Link></>}>
      <Button variant="secondary" size="lg" full onClick={googleSoon}><GoogleIcon /> Continue with Google</Button>
      <Divider />
      <motion.form animate={shake} onSubmit={submit} className="space-y-4" noValidate>
        <Input label="Email" type="email" autoComplete="email" value={form.email} onChange={(e) => { setForm({ ...form, email: e.target.value }); setError('') }} />
        <Input label="Password" type="password" autoComplete="current-password" value={form.password} error={error} onChange={(e) => { setForm({ ...form, password: e.target.value }); setError('') }} />
        <div className="flex justify-end">
          <button type="button" onClick={() => toast.info('Password reset emails arrive when we go live')} className="text-[13px] font-medium text-muted hover:text-ink">Forgot password?</button>
        </div>
        <Button type="submit" size="lg" full loading={loading}>Log in</Button>
      </motion.form>
    </AuthLayout>
  )
}
