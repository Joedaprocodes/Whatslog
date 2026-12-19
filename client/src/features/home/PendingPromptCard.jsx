import React, { useState } from 'react'
import Card from '../../components/Card.jsx'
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

  return (
    <Card className="p-4 border-[var(--color-coral)] flex flex-col gap-3">
      <p className="font-[family-name:var(--font-mono)] text-xs uppercase font-bold text-[var(--color-coral)]">
        ⚠️ {prompt.type === 'conflict' ? 'Conflict' : 'Ambiguous Command'}
      </p>

      {prompt.type === 'conflict' && (
        <>
          <div className="text-sm font-[family-name:var(--font-body)] text-[var(--color-text)]">
            <p><strong>Existing:</strong> {existing?.title}{existing?.date ? ` — ${new Date(existing.date).toLocaleDateString()}` : ''}</p>
            <p><strong>Incoming:</strong> {incoming?.title}{incoming?.date ? ` — ${new Date(incoming.date).toLocaleDateString()}` : ''}</p>
          </div>
          <div className="flex gap-2 flex-wrap">
            <Button size="sm" variant="primary" disabled={loading} onClick={() => resolve('update')}>
              Update existing
            </Button>
            <Button size="sm" variant="secondary" disabled={loading} onClick={() => resolve('create')}>
              Create new
            </Button>
            <Button size="sm" variant="ghost" disabled={loading} onClick={() => resolve('ignore')}>
              Ignore
            </Button>
          </div>
        </>
      )}

      {prompt.type === 'ambiguous' && (
        <>
          <p className="text-sm font-[family-name:var(--font-body)] text-[var(--color-text)]">
            Command: <em>{originalCommand}</em>
          </p>
          <div className="flex flex-col gap-2">
            {candidates?.map((c, i) => (
              <Button key={i} size="sm" variant="secondary" disabled={loading} onClick={() => resolve(String(i + 1))}>
                {i + 1}. {c.title || c.name || JSON.stringify(c)}
              </Button>
            ))}
          </div>
        </>
      )}
    </Card>
  )
}
