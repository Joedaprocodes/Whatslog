import React from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { getGroups, updateGroup } from '../../api/groups.js'
import Card from '../../components/Card.jsx'
import Toggle from '../../components/Toggle.jsx'
import Spinner from '../../components/Spinner.jsx'
import { useToast } from '../../components/Toast.jsx'

export default function GroupsTab() {
  const qc = useQueryClient()
  const toast = useToast()
  const { data: groups = [], isLoading } = useQuery({ queryKey: ['groups'], queryFn: getGroups })

  async function handleToggle(group) {
    try {
      await updateGroup(group.id)
      qc.invalidateQueries({ queryKey: ['groups'] })
      toast(`${group.name} ${group.is_allowlisted ? 'removed from' : 'added to'} allowlist`, 'success')
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  return (
    <div className="p-4 flex flex-col gap-4">
      <div>
        <h2 className="font-[family-name:var(--font-display)] text-2xl text-[var(--color-text)]">Groups</h2>
        <p className="font-[family-name:var(--font-body)] text-sm text-[var(--color-text-muted)] mt-1">
          Allowlisted groups have their messages scanned for events.
        </p>
      </div>

      {isLoading && <div className="flex justify-center py-8"><Spinner /></div>}

      {!isLoading && groups.length === 0 && (
        <div className="text-center py-16">
          <p className="font-[family-name:var(--font-heading)] text-lg text-[var(--color-text-muted)]">No groups found</p>
          <p className="font-[family-name:var(--font-body)] text-sm text-[var(--color-text-muted)] mt-1">
            Groups appear here after the bot connects to WhatsApp.
          </p>
        </div>
      )}

      <div className="flex flex-col gap-3">
        {groups.map((group) => (
          <Card key={group.id} className="p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-[family-name:var(--font-heading)] font-bold text-sm text-[var(--color-text)] truncate">
                {group.name}
              </p>
              <p className="font-[family-name:var(--font-mono)] text-[10px] text-[var(--color-text-muted)] truncate mt-0.5">
                {group.wa_jid}
              </p>
            </div>
            <Toggle
              checked={group.is_allowlisted}
              onChange={() => handleToggle(group)}
              label={group.is_allowlisted ? 'ON' : 'OFF'}
            />
          </Card>
        ))}
      </div>
    </div>
  )
}
