import { useQuery } from '@tanstack/react-query'
import { Bell, LogOut, Menu, Moon, Sun, X } from 'lucide-react'
import { useState } from 'react'
import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router-dom'
import { navigation } from '../navigation'
import { api, type User } from '../lib/api'
import { useAuth } from '../lib/auth'
import { label } from '../lib/format'
import { useOnline } from '../lib/install'
import { BottomBar } from './BottomBar'
import { Brand } from './Brand'
import { cx, Spinner } from './ui'

/** The frame around every signed-in page: sidebar, header and the page itself. */
export function AppLayout() {
  const { user, loading, logout, updateUser } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const location = useLocation()
  const online = useOnline()
  const unread = useQuery({
    queryKey: ['notifications', 'unread'],
    queryFn: () => api.get<{ unread: number }>('/notifications?page_size=1&unread_only=true'),
    refetchInterval: 30_000,
    enabled: Boolean(user),
  })

  if (loading) return <Spinner />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />

  const isDark = document.documentElement.classList.contains('dark')
  async function toggleTheme() {
    updateUser(await api.patch<User>('/me', { theme: isDark ? 'light' : 'dark' }))
  }

  const links = navigation.filter((item) => !item.roles || item.roles.includes(user.role))
  const count = unread.data?.unread ?? 0
  return (
    <div className="min-h-screen lg:pl-60">
      {menuOpen && (
        <div
          className="fixed inset-0 z-[1100] bg-black/50 lg:hidden"
          onClick={() => setMenuOpen(false)}
        />
      )}
      <aside
        className={cx(
          'fixed inset-y-0 left-0 z-[1200] flex w-60 flex-col border-r border-line bg-sidebar text-on-sidebar transition-transform lg:translate-x-0',
          menuOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex h-16 items-center justify-between px-5">
          <Link to="/app" onClick={() => setMenuOpen(false)}>
            <Brand />
          </Link>
          <button
            type="button"
            className="cursor-pointer p-1 lg:hidden"
            aria-label="Close menu"
            onClick={() => setMenuOpen(false)}
          >
            <X className="size-5" />
          </button>
        </div>
        <nav aria-label="Main" className="flex-1 space-y-0.5 overflow-y-auto px-3 py-2">
          {links.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/app'}
              onClick={() => setMenuOpen(false)}
              className={({ isActive }) =>
                cx(
                  'flex h-10 items-center gap-3 rounded-control px-3 text-[15px] font-medium',
                  isActive ? 'bg-sidebar-active' : 'opacity-85 hover:bg-sidebar-active/60',
                )
              }
            >
              <item.icon className="size-[18px]" aria-hidden />
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="flex items-center gap-3 border-t border-current/15 px-5 py-4">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-semibold">{user.full_name}</p>
            <p className="text-sm opacity-75">{label(user.role)}</p>
          </div>
          <button
            type="button"
            onClick={logout}
            aria-label="Sign out"
            title="Sign out"
            className="cursor-pointer rounded-control p-2 hover:bg-sidebar-active"
          >
            <LogOut className="size-[18px]" />
          </button>
        </div>
      </aside>

      <header className="sticky top-0 z-[1000] flex h-16 items-center gap-2 border-b border-line bg-surface px-4 sm:px-6">
        <button
          type="button"
          className="hidden cursor-pointer rounded-control p-2 hover:bg-hover sm:block lg:hidden"
          aria-label="Open menu"
          onClick={() => setMenuOpen(true)}
        >
          <Menu className="size-5" />
        </button>
        <div className="flex-1" />
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={isDark ? 'Use light theme' : 'Use dark theme'}
          className="cursor-pointer rounded-control p-2.5 hover:bg-hover"
        >
          {isDark ? <Sun className="size-5" /> : <Moon className="size-5" />}
        </button>
        <Link
          to="/app/notifications"
          aria-label={`Notifications, ${count} unread`}
          className="relative rounded-control p-2.5 hover:bg-hover"
        >
          <Bell className="size-5" />
          {count > 0 && (
            <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[11px] font-bold text-white">
              {count > 99 ? '99+' : count}
            </span>
          )}
        </Link>
      </header>
      {!online && (
        <p role="status" className="bg-warning-soft px-4 py-2 text-center text-sm text-warning-ink">
          No connection. New data comes back when you are online again.
        </p>
      )}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-8 max-sm:pb-24">
        <Outlet />
      </main>
      <BottomBar links={links} onMore={() => setMenuOpen(true)} />
    </div>
  )
}

/** Blocks a page for users without the right role. The API checks the role again. */
export function RequireRole({ roles }: { roles: string[] }) {
  const { user } = useAuth()
  return user && roles.includes(user.role) ? <Outlet /> : <Navigate to="/app" replace />
}
