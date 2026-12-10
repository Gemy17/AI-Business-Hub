import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion, useAnimationControls } from 'framer-motion'
import { ArrowLeft } from 'lucide-react'
import { TitleBar } from '@/components/TitleBar'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { toast } from '@/components/ui/Toast'
import { useStore } from '@/lib/store'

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
    <AuthLayout title="Create your account" sub="Takes about two minutes. Your details are saved on this computer." footer={<>Already have an account? <Link to="/login" className="font-medium text-ink underline-offset-4 hover:underline">Log in</Link></>}>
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
      <motion.form animate={shake} onSubmit={submit} className="space-y-4" noValidate>
        <Input label="Email" type="email" autoComplete="email" value={form.email} onChange={(e) => { setForm({ ...form, email: e.target.value }); setError('') }} />
        <Input label="Password" type="password" autoComplete="current-password" value={form.password} error={error} onChange={(e) => { setForm({ ...form, password: e.target.value }); setError('') }} />
        <Button type="submit" size="lg" full loading={loading}>Log in</Button>
      </motion.form>
    </AuthLayout>
  )
}
