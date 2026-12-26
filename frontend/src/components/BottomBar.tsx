import { Menu } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import type { navigation } from '../navigation'
import { cx } from './ui'

/** On phones the most important pages are at the bottom, where the thumb reaches them. */
export function BottomBar({ links, onMore }: { links: typeof navigation; onMore: () => void }) {
  const style =
    'flex min-w-0 flex-1 cursor-pointer flex-col items-center gap-0.5 px-1 py-2 text-[11px] font-medium'
  return (
    <nav
      aria-label="Quick links"
      className="fixed inset-x-0 bottom-0 z-[1000] flex border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] sm:hidden"
    >
      {links.slice(0, 4).map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.to === '/app'}
          className={({ isActive }) => cx(style, isActive ? 'text-accent-ink' : 'text-muted')}
        >
          <item.icon className="size-5" aria-hidden />
          <span className="max-w-full truncate">{item.label}</span>
        </NavLink>
      ))}
      <button type="button" onClick={onMore} className={cx(style, 'text-muted')}>
        <Menu className="size-5" aria-hidden />
        More
      </button>
    </nav>
  )
}
