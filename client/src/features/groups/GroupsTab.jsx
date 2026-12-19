import React from 'react'
import { Users, ShieldCheck, ShieldOff } from 'lucide-react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { getGroups, updateGroup }   from '../../api/groups.js'
import Card, { CardHeader, CardBody, CardFooter } from '../../components/Card.jsx'
import Badge    from '../../components/Badge.jsx'
import Toggle   from '../../components/Toggle.jsx'
import Spinner  from '../../components/Spinner.jsx'
import { useToast } from '../../components/Toast.jsx'

export default function GroupsTab() {
  const qc    = useQueryClient()
  const toast = useToast()
  const { data: groups = [], isLoading } = useQuery({ queryKey: ['groups'], queryFn: getGroups })

  async function handleToggle(group) {
    try {
      await updateGroup(group.id)
      qc.invalidateQueries({ queryKey: ['groups'] })
      toast(
        `${group.name} ${group.is_allowlisted ? 'removed from' : 'added to'} allowlist`,
        'success'
      )
    } catch (err) { toast(err.message, 'error') }
  }

  const monitored = groups.filter(g => g.is_allowlisted).length

  return (
    <div className="page-shell">
      <div className="flex flex-col gap-2">
        <span className="nb-page-kicker w-fit">Bot controls</span>
        <h1 className="nb-page-title">Groups.</h1>
        <p className="font-[family-name:var(--font-body)] text-sm text-[var(--color-text-muted)] max-w-md">
          Choose which WhatsApp groups Whatslog keeps an eye on.
        </p>
      </div>

      <div className="bg-[var(--color-sky)] text-black nb-border nb-shadow-sm px-4 py-4 flex gap-3 items-start">
        <ShieldCheck size={18} className="shrink-0 mt-0.5" />
        <div className="flex flex-col gap-1">
          <p className="font-[family-name:var(--font-mono)] text-[10px] font-bold uppercase tracking-widest">How it works</p>
          <p className="font-[family-name:var(--font-body)] text-sm leading-relaxed">
            Allowlisted groups have their messages scanned for events. Toggle to control which groups Whatslog monitors.
          </p>
        </div>
      </div>

      {groups.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 px-1">
          <span className="font-[family-name:var(--font-mono)] text-[10px] font-bold uppercase tracking-widest text-[var(--color-text-faint)]">
            {String(groups.length).padStart(2, '0')} found
          </span>
          <span className="w-2 h-2 rounded-full bg-[var(--border-color)] opacity-30" />
          <span className="font-[family-name:var(--font-mono)] text-[10px] font-bold uppercase tracking-widest text-[var(--color-green)]">
            {String(monitored).padStart(2, '0')} monitored
          </span>
        </div>
      )}

      {isLoading && (
        <div className="flex flex-col items-center justify-center gap-3 py-16">
          <Spinner size="lg" />
          <span className="font-[family-name:var(--font-mono)] text-[10px] font-bold uppercase tracking-widest text-[var(--color-text-faint)]">Finding your groups...</span>
        </div>
      )}

      {!isLoading && groups.length === 0 && (
        <div className="empty-state">
          <div className="w-16 h-16 flex items-center justify-center bg-[var(--color-raised)] nb-border nb-shadow-md">
            <Users size={30} className="text-[var(--color-text-muted)]" strokeWidth={2} />
          </div>
          <p className="font-[family-name:var(--font-display)] font-black text-xl uppercase text-[var(--color-text)]">No groups found</p>
          <p className="font-[family-name:var(--font-body)] text-sm text-[var(--color-text-muted)] max-w-xs leading-relaxed">
            Groups appear here once the WhatsApp bot connects and discovers your chats.
          </p>
        </div>
      )}

      <div className="flex flex-col gap-4">
        {groups.map(group => (
          <Card key={group.id} shadow="sm">
            <CardHeader divider>
              <div className="flex-1 min-w-0">
                <h3 className="font-[family-name:var(--font-heading)] font-bold text-base text-[var(--color-text)] truncate">
                  {group.name}
                </h3>
                <p className="font-[family-name:var(--font-mono)] text-[9px] uppercase tracking-widest text-[var(--color-text-faint)] mt-1">WhatsApp group</p>
              </div>
              <Badge variant={group.is_allowlisted ? 'success' : 'muted'} icon={group.is_allowlisted ? <ShieldCheck size={9} /> : <ShieldOff size={9} />}>
                {group.is_allowlisted ? 'Monitored' : 'Off'}
              </Badge>
            </CardHeader>
            <CardBody>
              <div className="flex items-center gap-2.5 min-w-0">
                <Users size={14} className="shrink-0 text-[var(--color-text-faint)]" />
                <span className="font-[family-name:var(--font-mono)] text-[11px] text-[var(--color-text-muted)] truncate">{group.wa_jid}</span>
              </div>
            </CardBody>
            <CardFooter className="justify-between">
              <span className="font-[family-name:var(--font-mono)] text-[10px] font-bold text-[var(--color-text-muted)] uppercase tracking-wide">
                {group.is_allowlisted ? 'Scanning messages' : 'Not scanning'}
              </span>
              <Toggle
                checked={group.is_allowlisted}
                onChange={() => handleToggle(group)}
              />
            </CardFooter>
          </Card>
        ))}
      </div>
    </div>
  )
}
