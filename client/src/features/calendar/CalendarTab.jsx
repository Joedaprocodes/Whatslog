import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getEvents } from '../../api/events.js'
import BottomSheet from '../../components/BottomSheet.jsx'
import EventCard from '../home/EventCard.jsx'

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December']

export default function CalendarTab() {
  const today = new Date()
  const [year,  setYear]  = useState(today.getFullYear())
  const [month, setMonth] = useState(today.getMonth())
  const [selectedDay, setSelectedDay] = useState(null)

  const { data: events = [] } = useQuery({ queryKey: ['events'], queryFn: getEvents })

  // Map date string (YYYY-MM-DD) → events[]
  const eventsByDay = {}
  for (const e of events) {
    if (!e.date) continue
    const key = new Date(e.date).toLocaleDateString('en-CA') // YYYY-MM-DD
    if (!eventsByDay[key]) eventsByDay[key] = []
    eventsByDay[key].push(e)
  }

  // Build calendar grid
  const firstDay = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()

  function prevMonth() {
    if (month === 0) { setYear(y => y - 1); setMonth(11) }
    else setMonth(m => m - 1)
  }
  function nextMonth() {
    if (month === 11) { setYear(y => y + 1); setMonth(0) }
    else setMonth(m => m + 1)
  }

  const selectedKey = selectedDay
    ? `${year}-${String(month + 1).padStart(2, '0')}-${String(selectedDay).padStart(2, '0')}`
    : null
  const selectedEvents = selectedKey ? (eventsByDay[selectedKey] || []) : []

  return (
    <div className="p-4 flex flex-col gap-4">
      {/* Month navigation */}
      <div className="flex items-center justify-between">
        <button onClick={prevMonth} className="font-[family-name:var(--font-heading)] font-bold text-lg px-3 py-1 border-[2px] border-[var(--border-color)] shadow-[var(--shadow-sm)] hover:shadow-[var(--shadow-md)] active:shadow-none active:translate-x-[2px] active:translate-y-[2px] transition-all bg-[var(--color-surface)] text-[var(--color-text)]">
          ←
        </button>
        <h2 className="font-[family-name:var(--font-heading)] font-bold text-lg text-[var(--color-text)]">
          {MONTHS[month]} {year}
        </h2>
        <button onClick={nextMonth} className="font-[family-name:var(--font-heading)] font-bold text-lg px-3 py-1 border-[2px] border-[var(--border-color)] shadow-[var(--shadow-sm)] hover:shadow-[var(--shadow-md)] active:shadow-none active:translate-x-[2px] active:translate-y-[2px] transition-all bg-[var(--color-surface)] text-[var(--color-text)]">
          →
        </button>
      </div>

      {/* Day headers */}
      <div className="grid grid-cols-7 border-[3px] border-[var(--border-color)]">
        {DAYS.map((d) => (
          <div key={d} className="p-1 text-center font-[family-name:var(--font-mono)] text-[10px] uppercase font-bold text-[var(--color-text-muted)] border-b-[2px] border-[var(--border-color)]">
            {d}
          </div>
        ))}

        {/* Empty cells for offset */}
        {Array.from({ length: firstDay }).map((_, i) => (
          <div key={`empty-${i}`} className="p-2 aspect-square border-b border-r border-[var(--border-color)] opacity-20" />
        ))}

        {/* Day cells */}
        {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
          const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
          const hasEvents = !!eventsByDay[key]
          const isToday = day === today.getDate() && month === today.getMonth() && year === today.getFullYear()

          return (
            <button
              key={day}
              onClick={() => setSelectedDay(hasEvents ? day : null)}
              className={[
                'p-1 aspect-square flex flex-col items-center justify-start gap-1',
                'border-b border-r border-[var(--border-color)]',
                'transition-colors',
                isToday ? 'bg-[var(--color-accent)]' : '',
                hasEvents ? 'cursor-pointer hover:bg-[var(--color-accent)]/30' : 'cursor-default',
              ].join(' ')}
            >
              <span className={`font-[family-name:var(--font-mono)] text-xs font-bold ${isToday ? 'text-black' : 'text-[var(--color-text)]'}`}>
                {day}
              </span>
              {hasEvents && (
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-coral)]" />
              )}
            </button>
          )
        })}
      </div>

      {/* Day detail sheet */}
      <BottomSheet
        open={!!selectedDay}
        onClose={() => setSelectedDay(null)}
        title={selectedDay ? `${MONTHS[month]} ${selectedDay}` : ''}
      >
        <div className="flex flex-col gap-3">
          {selectedEvents.length === 0
            ? <p className="font-[family-name:var(--font-body)] text-sm text-[var(--color-text-muted)]">No events this day.</p>
            : selectedEvents.map((e) => <EventCard key={e.id} event={e} />)
          }
        </div>
      </BottomSheet>
    </div>
  )
}
