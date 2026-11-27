import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button, Field, GridTable, WorkflowPage } from '../../components/ui'
import { active, uid, type Row } from '../../lib/db'
import { savePin } from '../../lib/sync'
import { commit, type Session } from '../sales/transactions'

export const staffRoles = {
  cashier: {
    label: 'Cashier',
    paths: [
      '/sale',
      '/slips',
      '/quotes',
      '/products',
      '/khata',
      '/customers',
      '/guide',
    ],
  },
  stock: {
    label: 'Stock viewer',
    paths: ['/products', '/movements', '/guide'],
  },
}
export type StaffRole = keyof typeof staffRoles
export const staffAccounts = (rows: Row[]) =>
  active(rows, 'settings').filter((row) => row.data.ref === 'staff')
export const staffPinScope = (scope: string, id: string) =>
  scope + ':staff:' + id
export const staffRole = (row: Row) =>
  row.data.status === 'stock' ? 'stock' : 'cashier'

export function StaffManagement({
  rows,
  session,
  scope,
}: {
  rows: Row[]
  session: Session
  scope: string
}) {
  const [editing, setEditing] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const accounts = staffAccounts(rows)
  const current = accounts.find((row) => row.id === editing)
  const hasOwnerPin = !!localStorage.getItem('hardware-pin:' + scope)
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!session.owner || session.cloud || !hasOwnerPin || saving) return
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name') || '').trim()
    const role = form.get('role')
    const pin = String(form.get('pin') || '')
    const id = current?.id || uid()
    setSaving(true)
    try {
      if (!name || (role !== 'cashier' && role !== 'stock'))
        throw Error('Enter a name and choose a role.')
      if ((!current || pin) && !/^\d{4,6}$/.test(pin))
        throw Error('Enter a 4–6 digit staff PIN.')
      if (pin) await savePin(staffPinScope(scope, id), pin)
      await commit(session, () => ({
        changes: [
          {
            id,
            kind: 'settings',
            data: {
              ref: 'staff',
              name,
              status: role,
              inactive: form.has('inactive'),
            },
          },
        ],
        result: null,
      }))
      setEditing(null)
      toast.success('Staff account saved')
    } catch (error) {
      toast.error((error as Error).message)
    } finally {
      setSaving(false)
    }
  }
  if (session.cloud)
    return <p>Staff accounts here are for the local browser workspace.</p>
  if (!hasOwnerPin)
    return <p>Set your owner PIN in Security before creating staff accounts.</p>
  return (
    <>
      <p>
        Cashiers can handle sales and customer payments. Stock viewers can view
        stock and movement history. Use the account menu to lock the workspace
        and sign in as staff.
      </p>
      <Button primary onClick={() => setEditing('')}>
        Add staff account
      </Button>
      <GridTable
        head={['Name', 'Role', 'Status', 'Actions']}
        body={accounts.map((row) => [
          row.data.name,
          staffRoles[staffRole(row)].label,
          row.data.inactive ? 'Inactive' : 'Active',
          <Button onClick={() => setEditing(row.id)}>
            Edit {row.data.name}
          </Button>,
        ])}
        empty="No staff accounts yet."
      />
      {editing !== null && (
        <WorkflowPage
          title={current ? 'Edit staff account' : 'Add staff account'}
          close={() => setEditing(null)}
        >
          <form onSubmit={save}>
            <Field label="Staff name">
              <input name="name" required defaultValue={current?.data.name} />
            </Field>
            <Field label="Role">
              <select
                name="role"
                defaultValue={current ? staffRole(current) : 'cashier'}
              >
                <option value="cashier">Cashier</option>
                <option value="stock">Stock viewer</option>
              </select>
            </Field>
            <Field label={current ? 'New PIN (optional)' : 'Staff PIN'}>
              <input
                name="pin"
                type="password"
                inputMode="numeric"
                pattern="[0-9]{4,6}"
                required={!current}
              />
            </Field>
            <label className="check">
              <input
                name="inactive"
                type="checkbox"
                defaultChecked={current?.data.inactive}
              />{' '}
              Inactive
            </label>
            <button className="primary" disabled={saving}>
              Save staff account
            </button>
          </form>
        </WorkflowPage>
      )}
    </>
  )
}
