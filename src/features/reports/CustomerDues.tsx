import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button, Empty, Panel, SearchInput, share } from '../../components/ui'
import { active, dayLabel, matches, money, type Row } from '../../lib/db'
import { WeekFilter } from './WeekFilter'

export function CustomerDues({
  rows,
  customers,
}: {
  rows: Row[]
  customers: Row[]
}) {
  const [selected, setSelected] = useState('')
  const [query, setQuery] = useState('')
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

  return (
    <Panel title="Top customers by amount due">
      <div className="toolbar">
        <SearchInput
          label="Search customers by name or phone"
          value={query}
          onChange={setQuery}
        />
      </div>
      <WeekFilter selected={selected} setSelected={setSelected} />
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
