import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge, GridTable, Panel, SearchInput } from '../../components/ui'
import { bankEntries, banks } from '../../lib/db/banks'
import { dayLabel, matches, money, type Row } from '../../lib/db'

export function DashboardBanks({ rows }: { rows: Row[] }) {
  const accounts = banks(rows)
  const [selected, select] = useState('')
  const [query, setQuery] = useState('')
  const account = accounts.find((row) => row.id === selected) || accounts[0]
  const entries = account ? bankEntries(rows, account.id) : []
  const balance =
    (account?.data.amount || 0) +
    entries.reduce((sum, entry) => sum + entry.amount, 0)
  return (
    <Panel
      title="Bank accounts"
      action={<Link to="/settings?tab=Bank+accounts">Manage accounts</Link>}
    >
      {account ? (
        <>
          <div className="chips" role="group" aria-label="Bank accounts">
            {accounts.map((row) => (
              <button
                key={row.id}
                className={account.id === row.id ? 'selected' : ''}
                aria-pressed={account.id === row.id}
                onClick={() => select(row.id)}
              >
                {row.data.name}
              </button>
            ))}
          </div>
          <p>
            Balance{' '}
            <Badge tone={balance < 0 ? 'danger' : 'success'}>
              {money(balance)}
            </Badge>
          </p>
          <div className="toolbar">
            <SearchInput
              label="Search bank transactions"
              value={query}
              onChange={setQuery}
            />
          </div>
          <GridTable
            head={['Date', 'Reference', 'Money in', 'Money out']}
            empty="No transactions for this bank yet."
            body={entries
              .slice(0, 30)
              .map((entry) => [
                entry.date ? dayLabel(entry.date) : '',
                entry.label,
                entry.amount > 0 ? money(entry.amount) : '',
                entry.amount < 0 ? money(-entry.amount) : '',
              ])}
          />
        </>
      ) : (
        <p>
          Add the bank accounts you use to collect payments and pay suppliers.
        </p>
      )}
    </Panel>
  )
}
