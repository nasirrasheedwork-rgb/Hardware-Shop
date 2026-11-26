import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button, Field, GridTable, WorkflowPage } from '../../components/ui'
import { banks } from '../../lib/db/banks'
import { money, paisa, type Row } from '../../lib/db'
import { commit, type Session } from '../sales/transactions'

export function BankAccounts({
  rows,
  session,
}: {
  rows: Row[]
  session: Session
}) {
  const [editing, setEditing] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const accounts = banks(rows)
  const selected = accounts.find((row) => row.id === editing)
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy || !session.owner) return
    const form = new FormData(e.currentTarget)
    const name = String(form.get('name') || '').trim()
    const note = String(form.get('note') || '').trim()
    const amount = paisa(form.get('opening'))
    setBusy(true)
    try {
      if (!name || !Number.isSafeInteger(amount))
        throw Error('Enter a bank account name and valid opening balance.')
      await commit(session, (current) => {
        if (
          banks(current).some(
            (row) =>
              row.id !== editing &&
              row.data.name?.toLowerCase() === name.toLowerCase(),
          )
        )
          throw Error('Use a distinct name for each account.')
        return {
          changes: [
            {
              id: editing || undefined,
              kind: 'settings',
              data: { ref: 'bank', name, note, amount },
            },
          ],
          result: null,
        }
      })
      setEditing(null)
      toast.success('Bank account saved')
    } catch (error) {
      toast.error((error as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="toolbar">
        <Button primary onClick={() => setEditing('')}>
          Add bank account
        </Button>
      </div>
      <GridTable
        head={['Account', 'Reference', 'Opening balance', 'Actions']}
        body={accounts.map((row) => [
          row.data.name,
          row.data.note,
          money(row.data.amount),
          <Button onClick={() => setEditing(row.id)}>
            Edit {row.data.name}
          </Button>,
        ])}
        empty="Add a bank account to track deposits and withdrawals."
      />
      {editing !== null && (
        <WorkflowPage
          title={selected ? 'Edit bank account' : 'Add bank account'}
          close={() => setEditing(null)}
        >
          <form onSubmit={save}>
            <Field label="Account name">
              <input name="name" required defaultValue={selected?.data.name} />
            </Field>
            <Field label="Reference (optional)">
              <input name="note" defaultValue={selected?.data.note} />
            </Field>
            <Field label="Opening balance (Rs)">
              <input
                name="opening"
                type="number"
                step=".01"
                defaultValue={(selected?.data.amount || 0) / 100}
              />
            </Field>
            <button className="primary" disabled={busy}>
              Save bank account
            </button>
          </form>
        </WorkflowPage>
      )}
    </>
  )
}
