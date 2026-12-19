import React, { useState } from 'react'
import { AlertTriangle, HelpCircle } from 'lucide-react'
import Card, { CardHeader, CardBody, CardFooter } from '../../components/Card.jsx'
import Button from '../../components/Button.jsx'
import { resolvePrompt } from '../../api/pendingPrompts.js'
import { useQueryClient } from '@tanstack/react-query'

export default function PendingPromptCard({ prompt }) {
  const qc = useQueryClient()
  const [loading, setLoading] = useState(false)
  const { existing, incoming, candidates, originalCommand } = prompt.payload || {}

  async function resolve(choice) {
    setLoading(true)
    try {
      await resolvePrompt(prompt.id, { choice })
      qc.invalidateQueries({ queryKey: ['pending-prompts'] })
      qc.invalidateQueries({ queryKey: ['events'] })
    } finally {
      setLoading(false)
    }
  }

  const isConflict = prompt.type === 'conflict'

  return (
    <Card shadow="md" className="!border-l-4 !border-l-[var(--color-coral)]">
      <CardHeader divider>
        <div className="flex items-center gap-3">
          <div className={`w-9 h-9 shrink-0 flex items-center justify-center nb-border nb-shadow-sm ${isConflict ? 'bg-[var(--color-coral)]' : 'bg-[var(--color-sky)]'}`}>
            {isConflict
              ? <AlertTriangle size={16} className="text-black" />
              : <HelpCircle size={16} className="text-black" />
            }
          </div>
          <div>
            <span className="nb-page-kicker">{isConflict ? 'Duplicate detected' : 'Ambiguous command'}</span>
            <p className="font-[family-name:var(--font-mono)] text-[9px] uppercase tracking-widest text-[var(--color-text-faint)] mt-1.5">Needs your attention</p>
          </div>
        </div>
      </CardHeader>

      <CardBody>
        {isConflict ? (
          <div className="flex flex-col gap-3">
            <div className="p-3 bg-[var(--color-raised)] nb-border nb-shadow-sm flex flex-col gap-1.5">
              <span className="nb-label">Existing</span>
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className="font-[family-name:var(--font-heading)] font-bold text-sm text-[var(--color-text)]">{existing?.title}</span>
                {existing?.date && <span className="text-[var(--color-text-muted)] font-[family-name:var(--font-mono)] text-[11px]">— {new Date(existing.date).toLocaleDateString()}</span>}
              </div>
            </div>
            <div className="p-3 bg-[var(--color-raised)] nb-border nb-shadow-sm flex flex-col gap-1.5">
              <span className="nb-label">Incoming</span>
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className="font-[family-name:var(--font-heading)] font-bold text-sm text-[var(--color-text)]">{incoming?.title}</span>
                {incoming?.date && <span className="text-[var(--color-text-muted)] font-[family-name:var(--font-mono)] text-[11px]">— {new Date(incoming.date).toLocaleDateString()}</span>}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            <span className="nb-label">Command received</span>
            <p className="font-[family-name:var(--font-mono)] text-sm text-[var(--color-text)] italic break-words">"{originalCommand}"</p>
          </div>
        )}
      </CardBody>

      <CardFooter>
        {isConflict ? (
          <>
            <Button size="xs" variant="primary" disabled={loading} onClick={() => resolve('update')}>Update existing</Button>
            <Button size="xs" variant="secondary" disabled={loading} onClick={() => resolve('create')}>Create new</Button>
            <Button size="xs" variant="ghost" disabled={loading} onClick={() => resolve('ignore')}>Ignore</Button>
          </>
        ) : (
          <div className="flex flex-col gap-2 w-full">
            {candidates?.map((c, i) => (
              <Button key={i} size="xs" variant="secondary" disabled={loading} className="w-full justify-start" onClick={() => resolve(String(i + 1))}>
                {i + 1}. {c.title || c.name || JSON.stringify(c)}
              </Button>
            ))}
          </div>
        )}
      </CardFooter>
    </Card>
  )
}
