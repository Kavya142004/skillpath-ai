import { useQueryClient } from '@tanstack/react-query'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, refreshSession, setSession, type User } from './api'

type AuthContextValue = {
  user: User | null
  loading: boolean
  login: (email: string, password: string) => Promise<void>
  register: (fullName: string, email: string, password: string) => Promise<void>
  logout: () => Promise<void>
  updateUser: (user: User) => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const queryClient = useQueryClient()

  // When the page loads, the refresh cookie (if there is one) signs the user in again.
  useEffect(() => {
    refreshSession()
      .then((found) => setUser((current) => current ?? found))
      .catch(() => undefined)
      .finally(() => setLoading(false))
    const onExpired = () => setUser(null)
    window.addEventListener('session-expired', onExpired)
    return () => window.removeEventListener('session-expired', onExpired)
  }, [])

  useEffect(() => {
    applyTheme(user?.theme ?? 'system')
  }, [user?.theme])

  async function start(path: string, body: object) {
    const session = await api.post<{ access_token: string; user: User }>(path, body)
    setSession(session)
    queryClient.clear()
    setUser(session.user)
  }

  const value: AuthContextValue = {
    user,
    loading,
    login: (email, password) => start('/auth/login', { email, password }),
    register: (full_name, email, password) =>
      start('/auth/register', { full_name, email, password }),
    logout: async () => {
      await api.post('/auth/logout').catch(() => undefined)
      setSession(null)
      setUser(null)
      queryClient.clear()
    },
    updateUser: setUser,
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside AuthProvider')
  return value
}

/** For pages that are only shown to signed-in users. */
export function useUser(): User {
  const { user } = useAuth()
  if (!user) throw new Error('This page needs a signed-in user')
  return user
}

const darkQuery = '(prefers-color-scheme: dark)'

export function applyTheme(theme: User['theme']) {
  const dark = theme === 'dark' || (theme === 'system' && window.matchMedia(darkQuery).matches)
  document.documentElement.classList.toggle('dark', dark)
}
