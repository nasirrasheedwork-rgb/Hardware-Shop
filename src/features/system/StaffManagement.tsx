import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import {
  Button,
  Field,
  GridTable,
  SidePanel,
  SecretInput,
} from '../../components/ui'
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
const permissions = [
  {
    id: 'sales',
    label: 'Sales and quotations',
    paths: ['/sale', '/slips', '/quotes'],
  },
  {
    id: 'accounts',
    label: 'Customers and Udhar payments',
    paths: ['/customers', '/khata'],
  },
  { id: 'products', label: 'View products', paths: ['/products'] },
  { id: 'movements', label: 'View stock movements', paths: ['/movements'] },
  { id: 'dashboard', label: 'Dashboard and bank balances', paths: ['/'] },
  { id: 'reports', label: 'Reports and exports', paths: ['/reports'] },
  { id: 'activity', label: 'Activity log', paths: ['/activity'] },
  {
    id: 'purchases',
    label: 'Purchases and supplier accounts',
    paths: ['/purchases', '/suppliers'],
  },
  { id: 'expenses', label: 'View and record expenses', paths: ['/expenses'] },
  {
    id: 'cash',
    label: 'Cash book, opening cash and day close',
    paths: ['/cash'],
  },
  { id: 'rates', label: 'Update rates', paths: ['/rates'] },
  {
    id: 'stock-edit',
    label: 'Create and edit products; adjust stock',
    paths: ['/products'],
  },
  {
    id: 'costs',
    label: 'View purchase rates and stock value',
    paths: ['/products'],
  },
  {
    id: 'discounts',
    label: 'Override prices and discounts at checkout',
    paths: ['/sale', '/quotes'],
  },
  {
    id: 'contacts',
    label: 'Add and edit customer and supplier details',
    paths: ['/customers'],
  },
  { id: 'reversals', label: 'Return items and void slips', paths: ['/slips'] },
  {
    id: 'sync',
    label: 'Synchronization, backup and restore',
    paths: ['/sync'],
  },
  {
    id: 'admin',
    label: 'Shop settings, security and staff management',
    paths: ['/settings'],
  },
]

export function staffAccess(row: Row) {
  if (!row.data.staffRoleName)
    return {
      ...staffRoles[staffRole(row)],
      permissions:
        staffRole(row) === 'cashier'
          ? ['sales', 'accounts', 'products']
          : ['products', 'movements'],
      full: false,
    }
  const granted = permissions.filter((permission) =>
    row.data.staffPermissions?.includes(permission.id),
  )
  return {
    label: row.data.staffRoleName,
    permissions: granted.map((permission) => permission.id),
    full: granted.length === permissions.length,
    paths: [...granted.flatMap((permission) => permission.paths), '/guide'],
  }
}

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
  const [checked, setChecked] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const accounts = staffAccounts(rows)
  const current = accounts.find((row) => row.id === editing)
  const hasOwnerPin = !!localStorage.getItem('hardware-pin:' + scope)
  function openEditor(account?: Row) {
    setChecked(account ? staffAccess(account).permissions : [])
    setEditing(account?.id || '')
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!session.owner || session.cloud || !hasOwnerPin || saving) return
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name') || '').trim()
    const role = String(form.get('role') || '').trim()
    const allowed = permissions
      .filter((permission) => form.has(permission.id))
      .map((permission) => permission.id)
    const pin = String(form.get('pin') || '')
    const id = current?.id || uid()
    setSaving(true)
    try {
      if (!name || !role) throw Error('Enter a staff name and role name.')
      if (!allowed.length) throw Error('Select at least one permission.')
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
              staffRoleName: role,
              staffPermissions: allowed,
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
        Name each role and select its permissions. Use the account menu to lock
        the workspace and sign in as staff.
      </p>
      <Button primary onClick={() => openEditor()}>
        Add staff account
      </Button>
      <GridTable
        head={['Name', 'Role', 'Status', 'Actions']}
        body={accounts.map((row) => [
          row.data.name,
          staffAccess(row).label,
          row.data.inactive ? 'Inactive' : 'Active',
          <Button onClick={() => openEditor(row)}>Edit {row.data.name}</Button>,
        ])}
        empty="No staff accounts yet."
      />
      {editing !== null && (
        <SidePanel
          title={current ? 'Edit staff account' : 'Add staff account'}
          close={() => setEditing(null)}
        >
          <form onSubmit={save}>
            <Field label="Staff name">
              <input name="name" required defaultValue={current?.data.name} />
            </Field>
            <Field label="Role name">
              <input
                name="role"
                required
                maxLength={60}
                defaultValue={current ? staffAccess(current).label : ''}
              />
            </Field>
            <fieldset className="staff-permissions">
              <legend>Permissions</legend>
              <label className="check">
                <input
                  type="checkbox"
                  checked={checked.length === permissions.length}
                  onChange={(event) =>
                    setChecked(
                      event.target.checked
                        ? permissions.map((permission) => permission.id)
                        : [],
                    )
                  }
                />
                Select all permissions
              </label>
              {permissions.map((permission) => (
                <label key={permission.id} className="check">
                  <input
                    type="checkbox"
                    name={permission.id}
                    checked={checked.includes(permission.id)}
                    onChange={(event) =>
                      setChecked((current) =>
                        event.target.checked
                          ? [...current, permission.id]
                          : current.filter((id) => id !== permission.id),
                      )
                    }
                  />
                  {permission.label}
                </label>
              ))}
            </fieldset>
            <Field label={current ? 'New PIN (optional)' : 'Staff PIN'}>
              <SecretInput
                name="pin"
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
        </SidePanel>
      )}
    </>
  )
}
