import { useQuery } from '@tanstack/react-query'
import { api } from './api'

export type Skill = {
  id: string
  name: string
  area: string
  needs: string[]
  hours: number
  link: string
  project: string
}
export type Profile = {
  career: string | null
  hours_per_week: number
  skills: { id: string; level: number }[]
}
export type Career = {
  id: string
  name: string
  about: string
  match: number | null
  readiness: number
  top_skills: string[]
}
export type Step = {
  id: string
  skill: string
  name: string
  status: 'todo' | 'doing' | 'done'
  reason: string
  hours: number
  hours_spent: number
  link: string
  project: string
  start_week: number
  end_week: number
}
export type Plan = {
  career: string
  career_name: string
  hours_per_week: number
  start_readiness: number
  readiness: number
  weeks_left: number
  steps: Step[]
}

export const levels = ['Beginner', 'Good', 'Expert']

export const useProfile = () =>
  useQuery({ queryKey: ['profile'], queryFn: () => api.get<Profile>('/profile') })

export function useSkills() {
  const skills = useQuery({
    queryKey: ['skills'],
    queryFn: () => api.get<Skill[]>('/skills'),
    staleTime: Infinity,
  })
  const names = new Map(skills.data?.map((s) => [s.id, s.name]))
  return { ...skills, nameOf: (id: string) => names.get(id) ?? id }
}
