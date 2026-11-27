import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { dayLabel, shopDay } from '../../lib/db'
import { shift } from './dates'
const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

function mondayOf(day: string) {
  const weekday = new Date(day + 'T12:00:00Z').getUTCDay()
  return shift(day, -((weekday + 6) % 7))
}

export function WeekFilter({
  selected,
  setSelected,
}: {
  selected: string
  setSelected: (date: string) => void
}) {
  const currentMonday = mondayOf(shopDay())
  const [week, setWeek] = useState(
    selected ? mondayOf(selected) : currentMonday,
  )
  const sunday = shift(week, 6)
  function changeWeek(offset: number) {
    setWeek((current) => shift(current, offset * 7))
  }

  function selectDate(day: string) {
    setSelected(day)
    if (day) setWeek(mondayOf(day))
  }

  return (
    <>
      <div className="due-filters">
        <button
          type="button"
          aria-pressed={!selected}
          onClick={() => setSelected('')}
        >
          All
        </button>
        <label>
          Custom date
          <input
            type="date"
            value={selected}
            onChange={(e) => selectDate(e.target.value)}
          />
        </label>
      </div>
      <div className="due-week">
        <button
          type="button"
          className="icon"
          aria-label="Previous week"
          onClick={() => changeWeek(-1)}
        >
          <ChevronLeft size={17} />
        </button>
        <strong aria-live="polite">
          {dayLabel(week)} to {dayLabel(sunday)}
        </strong>
        <button
          type="button"
          className="icon"
          aria-label="Next week"
          disabled={week >= currentMonday}
          onClick={() => changeWeek(1)}
        >
          <ChevronRight size={17} />
        </button>
      </div>
      <div className="due-days" role="group" aria-label="Day of week">
        {weekdays.map((label, index) => {
          const day = shift(week, index)
          return (
            <button
              type="button"
              key={day}
              aria-label={label + ' ' + dayLabel(day)}
              aria-pressed={day === selected}
              onClick={() => setSelected(day)}
            >
              <span>{label}</span>
              <small>{dayLabel(day).slice(0, 5)}</small>
            </button>
          )
        })}
      </div>
    </>
  )
}
