import {
  BadgeCheck,
  Bell,
  Brain,
  BriefcaseBusiness,
  Compass,
  LayoutDashboard,
  Route,
  ScrollText,
  Settings,
  SlidersHorizontal,
  Users,
  type LucideIcon,
} from 'lucide-react'

export const roles = ['student', 'admin']

type NavigationItem = { to: string; label: string; icon: LucideIcon; roles?: string[] }

export const navigation: NavigationItem[] = [
  { to: '/app', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/app/skills', label: 'My skills', icon: BadgeCheck },
  { to: '/app/careers', label: 'Careers', icon: Compass },
  { to: '/app/plan', label: 'Learning plan', icon: Route },
  { to: '/app/jobs', label: 'Job check', icon: BriefcaseBusiness },
  { to: '/app/model', label: 'How it works', icon: Brain },
  { to: '/app/catalog', label: 'Skill catalog', icon: SlidersHorizontal, roles: ['admin'] },
  { to: '/app/users', label: 'Users', icon: Users, roles: ['admin'] },
  { to: '/app/audit', label: 'Audit log', icon: ScrollText, roles: ['admin'] },
  { to: '/app/notifications', label: 'Notifications', icon: Bell },
  { to: '/app/settings', label: 'Settings', icon: Settings },
]
