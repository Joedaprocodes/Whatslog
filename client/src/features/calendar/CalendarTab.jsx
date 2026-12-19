import React, { useState } from 'react'
import { ChevronLeft, ChevronRight, CalendarDays } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { getEvents }   from '../../api/events.js'
import BottomSheet     from '../../components/BottomSheet.jsx'
import EventCard       from '../home/EventCard.jsx'

const DAYS   = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December']

export default function CalendarTab() {
  const today = new Date()
  const [year,  setYear]  = useState(today.getFullYear())
  const [month, setMonth] = useState(today.getMonth())
  const [selectedDay, setSelectedDay] = useState(null)

  const { data: events = [] } = useQuery({ queryKey: ['events'], queryFn: getEvents })

  const eventsByDay = {}
  for (const e of events) {
    if (!e.date) continue
    const key = new Date(e.date).toLocaleDateString('en-CA')
    if (!eventsByDay[key]) eventsByDay[key] = []
    eventsByDay[key].push(e)
  }

  const firstDayOfWeek = new Date(year, month, 1).getDay()
  const daysInMonth    = new Date(year, month + 1, 0).getDate()

  function prev() { if (month === 0) { setYear(y => y - 1); setMonth(11) } else setMonth(m => m - 1) }
  function next() { if (month === 11) { setYear(y => y + 1); setMonth(0) } else setMonth(m => m + 1) }

  const selectedKey    = selectedDay ? `${year}-${String(month + 1).padStart(2,'0')}-${String(selectedDay).padStart(2,'0')}` : null
  const selectedEvents = selectedKey ? (eventsByDay[selectedKey] || []) : []

  const navButton = 'w-10 h-10 flex items-center justify-center bg-[var(--color-surface)] nb-border nb-shadow-sm transition-all hover:-translate-x-px hover:-translate-y-px hover:nb-shadow-md active:translate-x-[2px] active:translate-y-[2px] active:nb-shadow-none'

  return (
    <div className="page-shell">
      <div className="flex flex-col gap-2">
        <span className="nb-page-kicker w-fit">At a glance</span>
        <h1 className="nb-page-title">Calendar.</h1>
        <p className="font-[family-name:var(--font-body)] text-sm text-[var(--color-text-muted)] max-w-md">
          Tap a marked day to see what's happening.
        </p>
      </div>

      <div className="flex items-center justify-between gap-4">
        <button onClick={prev} className={navButton} aria-label="Previous month">
          <ChevronLeft size={18} />
        </button>
        <div className="text-center min-w-0">
          <p className="font-[family-name:var(--font-display)] font-black text-xl sm:text-2xl uppercase tracking-tight leading-none text-[var(--color-text)] truncate">
            {MONTHS[month]}
          </p>
          <p className="font-[family-name:var(--font-mono)] text-xs font-bold text-[var(--color-text-faint)] mt-1.5">{year}</p>
        </div>
        <button onClick={next} className={navButton} aria-label="Next month">
          <ChevronRight size={18} />
        </button>
      </div>

      <div className="nb-border bg-[var(--color-surface)] nb-shadow-md overflow-hidden">
        <div className="grid grid-cols-7 nb-border-b bg-[var(--color-raised)]">
          {DAYS.map(d => (
            <div key={d} className="py-3 text-center font-[family-name:var(--font-mono)] text-[9px] font-bold uppercase tracking-widest text-[var(--color-text-muted)] nb-border-r last:border-r-0">
              {d}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7">
          {Array.from({ length: firstDayOfWeek }).map((_, i) => (
            <div key={`e${i}`} className="aspect-square nb-border-b nb-border-r opacity-0" />
          ))}
          {Array.from({ length: daysInMonth }, (_, i) => i + 1).map(day => {
            const key      = `${year}-${String(month + 1).padStart(2,'0')}-${String(day).padStart(2,'0')}`
            const hasEvents = !!eventsByDay[key]
            const isToday   = day === today.getDate() && month === today.getMonth() && year === today.getFullYear()
            const isSelected = day === selectedDay

            return (
              <button
                key={day}
                onClick={() => hasEvents ? setSelectedDay(day === selectedDay ? null : day) : null}
                className={[
                  'aspect-square flex flex-col items-center justify-center gap-1 nb-border-b nb-border-r transition-all duration-75',
                  isSelected  ? 'bg-[var(--color-text)]' : '',
                  isToday && !isSelected ? 'bg-[var(--color-accent)]' : '',
                  hasEvents && !isSelected && !isToday ? 'hover:bg-[var(--color-raised)] cursor-pointer' : '',
                  !hasEvents ? 'cursor-default' : '',
                ].join(' ')}
              >
                <span className={[
                  'font-[family-name:var(--font-mono)] text-xs font-bold leading-none',
                  isSelected ? 'text-[var(--color-bg)]' : isToday ? 'text-black' : 'text-[var(--color-text)]',
                ].join(' ')}>
                  {day}
                </span>
                {hasEvents && (
                  <span className={[
                    'w-2 h-2 rounded-full nb-border',
                    isSelected ? 'bg-[var(--color-accent)]' : 'bg-[var(--color-coral)]',
                  ].join(' ')} />
                )}
              </button>
            )
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-1">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-[var(--color-coral)] nb-border" />
          <span className="font-[family-name:var(--font-mono)] text-[9px] font-bold text-[var(--color-text-muted)] uppercase tracking-wide">Has events</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-4 h-4 bg-[var(--color-accent)] nb-border nb-shadow-sm" />
          <span className="font-[family-name:var(--font-mono)] text-[9px] font-bold text-[var(--color-text-muted)] uppercase tracking-wide">Today</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-4 h-4 bg-[var(--color-text)] nb-border" />
          <span className="font-[family-name:var(--font-mono)] text-[9px] font-bold text-[var(--color-text-muted)] uppercase tracking-wide">Selected</span>
        </div>
      </div>

      <div className="flex items-center gap-2 px-1 text-[var(--color-text-faint)]">
        <CalendarDays size={12} />
        <span className="font-[family-name:var(--font-mono)] text-[9px] uppercase tracking-widest">
          {events.length} event{events.length === 1 ? '' : 's'} on file
        </span>
      </div>

      <BottomSheet
        open={!!selectedDay}
        onClose={() => setSelectedDay(null)}
        title={selectedDay ? `${MONTHS[month]} ${selectedDay}, ${year}` : ''}
      >
        {selectedEvents.length === 0
          ? <p className="font-[family-name:var(--font-body)] text-sm text-[var(--color-text-muted)]">No events on this day.</p>
          : selectedEvents.map(e => <EventCard key={e.id} event={e} />)
        }
      </BottomSheet>
    </div>
  )
}
