import { useQuery } from '@tanstack/react-query'
import { BarList } from '../components/charts'
import { Card, PageHeader, QueryState } from '../components/ui'
import { api } from '../lib/api'
import { formatNumber } from '../lib/format'
import { type Career } from '../lib/skills'

type Match = { accuracy: number; macro_f1: number; top3_accuracy: number }
type Suggestions = { hit_5: number; hit_10: number; mean_reciprocal_rank: number }
type ModelCard = {
  people: number
  test_people: number
  careers: number
  skills: number
  career_match: Match & { always_most_common: Match; found_per_career: Record<string, number> }
  suggestions: { personal: Suggestions; popular_in_career: Suggestions }
  matching: { requirements: number; sentences: { best_of_60: number }; same_words: { best_of_60: number } }
}

const percent = (value: number) => `${(value * 100).toFixed(1)}%`

export function ModelPage() {
  const card = useQuery({ queryKey: ['model-card'], queryFn: () => api.get<ModelCard>('/model-card') })
  const careers = useQuery({ queryKey: ['careers'], queryFn: () => api.get<Career[]>('/careers') })
  const nameOf = (id: string) => careers.data?.find((c) => c.id === id)?.name ?? id
  return (
    <>
      <PageHeader title="How it works" subtitle="Tested with people and sentences the models did not know." />
      <QueryState query={card}>
        {(data) => {
          const { career_match: match, suggestions } = data
          return (
            <div className="space-y-5">
              <div className="grid gap-5 lg:grid-cols-2">
                <Card title="Which skill to learn next">
                  <Compare
                    rows={[
                      ['Hidden skill in the first 5 suggestions', suggestions.personal.hit_5, suggestions.popular_in_career.hit_5],
                      ['Hidden skill in the first 10', suggestions.personal.hit_10, suggestions.popular_in_career.hit_10],
                    ]}
                    other="Most popular in the career"
                  />
                  <p className="mt-4 text-muted">
                    We took {formatNumber(data.test_people)} people who were not used for training, hid one of
                    their skills, and checked if the model suggests it.
                  </p>
                </Card>
                <Card title="Which career fits">
                  <Compare
                    rows={[
                      ['Real career in the first 3', match.top3_accuracy, match.always_most_common.top3_accuracy],
                      ['Real career in first place', match.accuracy, match.always_most_common.accuracy],
                      ['Average F1 of all careers', match.macro_f1, match.always_most_common.macro_f1],
                    ]}
                    other="Always the most common"
                  />
                  <p className="mt-4 text-muted">
                    This is a hard question with {data.careers} careers, because full-stack, back-end and front-end
                    developers use the same tools. Our first version gave every career the same chance and was right
                    in only 37% of the cases. Now the model also knows how common a career is. The price: rare
                    careers like testing are seldom in first place, so look at the first three.
                  </p>
                </Card>
              </div>
              <Card title="Which line of a resume fits to a requirement">
                <Compare
                  rows={[['Right line in first place, out of 60', data.matching.sentences.best_of_60, data.matching.same_words.best_of_60]]}
                  other="Equal words"
                  test="On our own examples"
                />
                <p className="mt-4 text-muted">
                  Tested with {data.matching.requirements} requirements that we wrote together with a fitting line in other words. The
                  sentence network (MiniLM) knows that "work well in a team" and "worked with four other students" belong together. It is
                  a help, not a decision.
                </p>
              </Card>
              <Card title="How often each career is recognized in first place">
                <BarList
                  data={Object.entries(match.found_per_career)
                    .map(([id, value]) => ({ label: nameOf(id), value }))
                    .sort((a, b) => b.value - a.value)}
                  format={percent}
                />
              </Card>
              <Card title="Where the numbers come from">
                <ul className="list-disc space-y-2 pl-5">
                  <li>
                    {formatNumber(data.people)} survey answers with a career and at least three of our {data.skills} skills.
                  </li>
                  <li>
                    The survey shows what people use, not what employers ask for. It has no questions about Git,
                    testing or communication, so these are missing here too.
                  </li>
                  <li>The hours for each skill are our own estimate, not data.</li>
                  <li>
                    Data: Stack Overflow Developer Survey 2025, Open Database License.
                  </li>
                </ul>
              </Card>
            </div>
          )
        }}
      </QueryState>
    </>
  )
}

function Compare({ rows, other, test = 'On unseen people' }: { rows: [string, number, number][]; other: string; test?: string }) {
  return (
    <table className="w-full">
      <thead>
        <tr className="border-b border-line text-left text-sm text-muted">
          <th className="pb-2 font-semibold">{test}</th>
          <th className="pb-2 pl-4 text-right font-semibold">SkillPath AI</th>
          <th className="pb-2 pl-4 text-right font-semibold">{other}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([name, ours, simple]) => (
          <tr key={name} className="border-b border-line last:border-0">
            <td className="py-2.5">{name}</td>
            <td className={`pl-4 text-right text-lg tabular-nums ${ours > simple ? 'font-bold' : ''}`}>{percent(ours)}</td>
            <td className={`pl-4 text-right text-lg tabular-nums ${simple > ours ? 'font-bold' : ''}`}>{percent(simple)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
