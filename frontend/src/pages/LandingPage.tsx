import { Check } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Brand } from '../components/Brand'
import { buttonClass, cx } from '../components/ui'
import { useAuth } from '../lib/auth'

const stops = [
  { name: 'HTML and CSS', text: 'You know this', done: true },
  { name: 'JavaScript', text: 'You know this', done: true },
  { name: 'TypeScript', text: 'Weeks 1 to 3' },
  { name: 'React', text: 'Weeks 3 to 7' },
  { name: 'Front-end developer', text: 'Your goal', goal: true },
]

const steps = [
  { title: 'Tell us what you know', text: 'Tick your skills or upload your resume as a PDF. It is read once and not saved.' },
  { title: 'See where you fit', text: 'Your skills are compared with 22,352 developers in 14 careers.' },
  { title: 'Get your line', text: 'The missing skills in the right order, with a course, a practice project and the weeks you need.' },
  { title: 'Check real jobs', text: 'Paste a job description and see which skills you have, which are close and which are missing.' },
]

export function LandingPage() {
  const { user } = useAuth()
  return (
    <div className="bg-surface">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
        <Brand />
        <nav className="flex items-center gap-2">
          {user ? (
            <Link to="/app" className={buttonClass()}>
              Open dashboard
            </Link>
          ) : (
            <>
              <Link to="/login" className={buttonClass('ghost')}>
                Sign in
              </Link>
              <Link to="/register" className={cx(buttonClass(), 'max-sm:hidden')}>
                Create account
              </Link>
            </>
          )}
        </nav>
      </header>
      <main>
        <section className="mx-auto grid max-w-6xl gap-14 px-4 pb-20 pt-10 sm:px-6 lg:grid-cols-[1.2fr_1fr]">
          <div className="self-center">
            <h1 className="text-5xl font-extrabold leading-[1.02] tracking-tight sm:text-7xl">
              From what you know to the job you want.
            </h1>
            <p className="mt-6 max-w-lg text-lg text-muted">
              SkillPath compares your skills with real developers, finds what is missing and plans the way,
              week by week.
            </p>
            <Link to={user ? '/app/skills' : '/register'} className={cx(buttonClass(), 'mt-8 h-12 px-7 text-base')}>
              Plan my way
            </Link>
          </div>
          <ol aria-label="Example of a learning plan" className="self-center">
            {stops.map((stop, i) => (
              <li key={stop.name} className="relative flex gap-6 pb-9 last:pb-0">
                {i < stops.length - 1 && (
                  <span className={cx('absolute bottom-0 left-4 top-4 w-3 -translate-x-1/2', stop.done ? 'bg-accent' : 'bg-line')} />
                )}
                <span
                  className={cx(
                    'relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full border-[6px]',
                    stop.done ? 'border-accent bg-accent text-on-accent' : stop.goal ? 'border-ink bg-surface' : 'border-line-strong bg-surface',
                  )}
                >
                  {stop.done && <Check className="size-5" strokeWidth={4} />}
                </span>
                <span>
                  <b className="block text-2xl leading-8 tracking-tight">{stop.name}</b>
                  <span className="text-muted">{stop.text}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>
        <section className="bg-page">
          <ol className="mx-auto grid max-w-6xl gap-x-10 gap-y-10 px-4 py-16 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
            {steps.map((step, i) => (
              <li key={step.title}>
                <span className="flex size-9 items-center justify-center rounded-full bg-accent font-bold text-on-accent">{i + 1}</span>
                <h2 className="mt-4 text-lg font-bold">{step.title}</h2>
                <p className="mt-1.5 text-muted">{step.text}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>
      <footer className="mx-auto max-w-6xl px-4 py-8 text-sm text-muted sm:px-6">
        Student project. Data: Stack Overflow Developer Survey 2025 (Open Database License).
      </footer>
    </div>
  )
}
