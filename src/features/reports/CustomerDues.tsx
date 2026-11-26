import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button, Empty, Panel, SearchInput, share } from '../../components/ui'
import {
  active,
  dayLabel,
  matches,
  money,
  shopDay,
  type Row,
} from '../../lib/db'
import { shift } from './dates'

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

function mondayOf(day: string) {
  const weekday = new Date(day + 'T12:00:00Z').getUTCDay()
  return shift(day, -((weekday + 6) % 7))
}

export function CustomerDues({
  rows,
  customers,
}: {
  rows: Row[]
  customers: Row[]
}) {
  const today = shopDay()
  const currentMonday = mondayOf(today)
  const [week, setWeek] = useState(currentMonday)
  const [selected, setSelected] = useState('')
  const [query, setQuery] = useState('')
  const sunday = shift(week, 6)
  const dueCustomers = useMemo(() => {
    const balances = new Map<string, number>()
    for (const entry of active(rows, 'ledger')) {
      const { party, date, amount = 0 } = entry.data
      if (party && (!selected || date === selected))
        balances.set(party, (balances.get(party) || 0) + amount)
    }
    return customers
      .map((customer) => ({ customer, due: balances.get(customer.id) || 0 }))
      .filter(
        (item) =>
          item.due > 0 &&
          matches(query, item.customer.data.name, item.customer.data.phone),
      )
      .sort(
        (a, b) =>
          b.due - a.due ||
          (a.customer.data.name || '').localeCompare(
            b.customer.data.name || '',
          ),
      )
      .slice(0, 5)
  }, [rows, customers, selected, query])

  function changeWeek(offset: number) {
    setWeek((current) => shift(current, offset * 7))
  }

  function selectDate(day: string) {
    setSelected(day)
    if (day) setWeek(mondayOf(day))
  }

  return (
    <Panel title="Top customers by amount due">
      <div className="toolbar">
        <SearchInput
          label="Search customers by name or phone"
          value={query}
          onChange={setQuery}
        />
      </div>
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
      <p className="due-date" aria-live="polite">
        {selected
          ? 'Net amount due on ' + dayLabel(selected)
          : 'Outstanding balances across all dates'}
      </p>
      {dueCustomers.length ? (
        <div className="stack-list">
          {dueCustomers.map(({ customer, due }) => (
            <div key={customer.id}>
              <Link to={'/khata?party=' + customer.id}>
                {customer.data.name}
              </Link>
              <strong>{money(due)}</strong>
              {!selected && customer.data.phone && (
                <Button
                  onClick={() =>
                    share(
                      customer.data.phone,
                      'Hello ' +
                        customer.data.name +
                        ', your balance is ' +
                        money(due) +
                        '. Thank you.',
                    )
                  }
                >
                  Remind
                </Button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <Empty
          text={
            selected
              ? 'No customers have a net amount due from this date.'
              : 'No outstanding customer balances.'
          }
        />
      )}
    </Panel>
  )
}
