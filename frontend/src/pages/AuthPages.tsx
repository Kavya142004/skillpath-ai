import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { Brand } from '../components/Brand'
import { Button, FormError, Input } from '../components/ui'
import { ApiError } from '../lib/api'
import { useAuth } from '../lib/auth'

function AuthFrame({ title, children }: { title: string; children: ReactNode }) {
  const { user } = useAuth()
  const location = useLocation()
  if (user) return <Navigate to={location.state?.from ?? '/app'} replace />
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <Link to="/" className="mb-8 text-ink">
        <Brand />
      </Link>
      <div className="w-full max-w-md rounded-card border border-line bg-surface p-6 sm:p-8">
        <h1 className="mb-6 text-2xl font-bold">{title}</h1>
        {children}
      </div>
    </main>
  )
}

function useSubmit(action: () => Promise<void>, validate: () => Record<string, string>) {
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const problems = validate()
    setErrors(problems)
    setMessage('')
    if (Object.keys(problems).length > 0) return
    setBusy(true)
    try {
      await action()
    } catch (error) {
      const apiError = error as ApiError
      setErrors(apiError.fields ?? {})
      setMessage(apiError.message)
    } finally {
      setBusy(false)
    }
  }
  return { errors, message, busy, onSubmit }
}

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function LoginPage() {
  const { login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const form = useSubmit(
    () => login(email, password),
    () => {
      const errors: Record<string, string> = {}
      if (!emailPattern.test(email)) errors.email = 'Enter a valid email address.'
      if (!password) errors.password = 'Enter your password.'
      return errors
    },
  )
  return (
    <AuthFrame title="Sign in">
      <form onSubmit={form.onSubmit} noValidate className="space-y-4">
        <FormError>{form.message}</FormError>
        <Input
          label="Email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={form.errors.email}
        />
        <Input
          label="Password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={form.errors.password}
        />
        <Button type="submit" loading={form.busy} className="w-full">
          Sign in
        </Button>
      </form>
      <p className="mt-6 text-center text-muted">
        New here?{' '}
        <Link to="/register" className="font-semibold text-accent-ink underline">
          Create an account
        </Link>
      </p>
    </AuthFrame>
  )
}

export function RegisterPage() {
  const { register } = useAuth()
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const form = useSubmit(
    () => register(fullName, email, password),
    () => {
      const errors: Record<string, string> = {}
      if (fullName.trim().length < 2) errors.full_name = 'Enter your name.'
      if (!emailPattern.test(email)) errors.email = 'Enter a valid email address.'
      if (password.length < 10) errors.password = 'Use at least 10 characters.'
      return errors
    },
  )
  return (
    <AuthFrame title="Create your account">
      <form onSubmit={form.onSubmit} noValidate className="space-y-4">
        <FormError>{form.message}</FormError>
        <Input
          label="Full name"
          autoComplete="name"
          value={fullName}
          onChange={(event) => setFullName(event.target.value)}
          error={form.errors.full_name}
        />
        <Input
          label="Email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={form.errors.email}
        />
        <Input
          label="Password"
          type="password"
          autoComplete="new-password"
          hint="At least 10 characters."
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={form.errors.password}
        />
        <Button type="submit" loading={form.busy} className="w-full">
          Create account
        </Button>
      </form>
      <p className="mt-6 text-center text-muted">
        Already registered?{' '}
        <Link to="/login" className="font-semibold text-accent-ink underline">
          Sign in
        </Link>
      </p>
    </AuthFrame>
  )
}
