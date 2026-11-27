import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  CloudDownload,
  CloudUpload,
  Database as DatabaseIcon,
  History,
  Plus,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { toast } from 'sonner'
import {
  active,
  backup,
  dayLabel,
  device,
  matches,
  restore,
  shopDay,
  type Data,
  type Row,
} from '../../lib/db'
import { clearDemo, isDemo, seedDemo } from '../../lib/db/seed'
import { savePin } from '../../lib/sync'
import {
  Badge,
  Button,
  Empty,
  Field,
  GridTable,
  WorkflowPage,
  SearchInput,
  Page,
  Panel,
} from '../../components/ui'
import { WeekFilter } from '../reports/WeekFilter'
import { StaffManagement } from './StaffManagement'
import { BankAccounts } from './BankAccounts'
import { Subcategories } from '../inventory/Subcategories'
import { categorySubcategories } from '../inventory/catalog'
import { expenses } from '../money/Money'
import { commit, methods, type Session } from '../sales/transactions'
const settingTabs = [
  'Shop profile',
  'Invoice and printing',
  'Units and categories',
  'Expense categories',
  'Payment methods',
  'Bank accounts',
  'Staff management',
  'Stock rules',
  'Appearance',
  'Language',
  'Security',
  'Backup',
  'Demo data',
]
export type Theme = 'system' | 'light' | 'dark'
export function Settings({
  rows,
  session,
  theme,
  changeTheme,
  scope,
  language,
  changeLanguage,
  openDemo,
}: {
  rows: Row[]
  session: Session
  theme: Theme
  changeTheme: (t: Theme) => void
  scope: string
  language: string
  changeLanguage: (l: string) => void
  openDemo: () => void
}) {
  const [params, setParams] = useSearchParams(),
    tab = params.get('tab') || 'Shop profile',
    [settingsQuery, setSettingsQuery] = useState(''),
    [cat, setCat] = useState<string | null>(null),
    [busy, setBusy] = useState(false),
    [confirm, setConfirm] = useState(false)
  const settings = active(rows, 'settings'),
    shop = settings.find((r) => r.data.ref === 'shop'),
    costCategories = settings.find((r) => r.data.ref === 'expenses'),
    categories = active(rows, 'category')
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget),
      val = (k: string) => String(f.get(k) || '').trim()
    try {
      if (tab === 'Security') {
        await savePin(scope, val('pin'))
        localStorage.setItem('hardware-idle:' + scope, val('idle'))
        toast.success('PIN and auto-lock saved')
        return
      }
      const logo = f.get('logo')
      let logoUrl = shop?.data.logo
      if (logo instanceof File && logo.size) {
        if (
          !['image/png', 'image/jpeg', 'image/webp'].includes(logo.type) ||
          logo.size > 524288
        )
          throw Error('Choose a PNG, JPEG or WebP image of 512 KB or less.')
        logoUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => resolve(String(reader.result))
          reader.onerror = () => reject(Error('Could not read the logo.'))
          reader.readAsDataURL(logo)
        })
      }
      const data: Data =
        tab === 'Shop profile'
          ? {
              name: val('name'),
              address: val('address'),
              phone: val('phone'),
              ntn: val('ntn'),
              footer: val('footer'),
              logo: f.has('remove-logo') ? undefined : logoUrl,
            }
          : tab === 'Invoice and printing'
            ? {
                format: val('format'),
                nearest: f.has('nearest'),
                showPrevious: f.has('previous'),
              }
            : tab === 'Stock rules'
              ? { negative: f.has('negative') }
              : tab === 'Payment methods'
                ? {
                    paymentMethods: methods.filter(
                      (method) => method === 'Cash' || f.has(method),
                    ),
                  }
                : { name: 'Expense categories', note: val('categories') }
      const target = tab === 'Expense categories' ? costCategories : shop
      await commit(session, () => ({
        changes: [
          {
            id: target?.id,
            kind: 'settings',
            data: {
              ...target?.data,
              ...data,
              ref: tab === 'Expense categories' ? 'expenses' : 'shop',
            },
          },
        ],
        result: null,
      }))
      toast.success('Settings saved')
    } catch (e) {
      toast.error((e as Error).message)
    }
  }
  const editCat = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget),
      name = String(f.get('name') || '').trim(),
      color = String(f.get('color') || '#6366f1')
    try {
      if (!name) throw Error('Enter a category name.')
      await commit(session, (current) => {
        if (
          active(current, 'category').some(
            (r) =>
              r.id !== cat && r.data.name?.toLowerCase() === name.toLowerCase(),
          )
        )
          throw Error('This category already exists.')
        return {
          changes: [
            {
              id: cat || undefined,
              kind: 'category',
              data: {
                name,
                color,
                inactive: f.has('inactive'),
                subcategories: cat
                  ? categorySubcategories(current.find((row) => row.id === cat))
                  : undefined,
              },
            },
          ],
          result: null,
        }
      })
      setCat(null)
      toast.success('Category saved')
    } catch (e) {
      toast.error((e as Error).message)
    }
  }
  async function demo(clear: boolean) {
    setBusy(true)
    try {
      if (clear) await clearDemo(session)
      else await seedDemo(session)
      toast.success(clear ? 'Demo data removed' : 'Demo data loaded')
      setConfirm(false)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <Page
        title="Settings"
        subtitle="Configure your shop, catalog and devices."
      />
      <div className="settings-grid">
        <nav className="panel settings-nav" aria-label="Settings sections">
          <SearchInput
            label="Search settings"
            value={settingsQuery}
            onChange={setSettingsQuery}
          />
          {settingTabs
            .filter((tab) => matches(settingsQuery, tab))
            .map((t) => (
              <button
                key={t}
                className={tab === t ? 'selected' : ''}
                onClick={() => setParams({ tab: t })}
              >
                {t}
              </button>
            ))}
        </nav>
        <Panel
          title={tab}
          action={
            tab === 'Units and categories' && (
              <Button primary onClick={() => setCat('')}>
                <Plus size={16} /> Add category
              </Button>
            )
          }
        >
          {[
            'Shop profile',
            'Invoice and printing',
            'Expense categories',
            'Payment methods',
            'Stock rules',
            'Security',
          ].includes(tab) && (
            <form key={tab} onSubmit={save}>
              {tab === 'Shop profile' && (
                <div className="form-grid">
                  {(
                    [
                      ['name', 'Shop name'],
                      ['address', 'Address'],
                      ['phone', 'Phone'],
                      ['ntn', 'NTN'],
                      ['footer', 'Receipt footer'],
                    ] as const
                  ).map(([key, label]) => (
                    <Field key={key} label={label}>
                      <input
                        required={key === 'name'}
                        name={key}
                        defaultValue={shop?.data[key]}
                      />
                    </Field>
                  ))}
                  <Field label="Shop logo">
                    <input
                      name="logo"
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                    />
                  </Field>
                  {shop?.data.logo && (
                    <label className="check">
                      <input name="remove-logo" type="checkbox" /> Remove
                      existing logo
                    </label>
                  )}
                </div>
              )}
              {tab === 'Invoice and printing' && (
                <>
                  <Field label="Default print format">
                    <select
                      name="format"
                      defaultValue={shop?.data.format || '80mm'}
                    >
                      <option>80mm</option>
                      <option>A4</option>
                    </select>
                  </Field>
                  <label className="check">
                    <input
                      name="nearest"
                      type="checkbox"
                      defaultChecked={shop?.data.nearest}
                    />{' '}
                    Round to the nearest rupee
                  </label>
                  <label className="check">
                    <input
                      name="previous"
                      type="checkbox"
                      defaultChecked={shop?.data.showPrevious !== false}
                    />{' '}
                    Show previous account balance
                  </label>
                </>
              )}
              {tab === 'Expense categories' && (
                <Field label="Categories, one per line">
                  <textarea
                    name="categories"
                    rows={9}
                    required
                    defaultValue={
                      costCategories?.data.note || expenses.join('\n')
                    }
                  />
                </Field>
              )}
              {tab === 'Payment methods' && (
                <div className="form-grid">
                  {methods
                    .filter((method) => method !== 'Cheque')
                    .map((method) => (
                      <label className="check" key={method}>
                        <input
                          type="checkbox"
                          name={method}
                          disabled={method === 'Cash'}
                          defaultChecked={
                            method === 'Cash' ||
                            (shop?.data.paymentMethods ?? methods).includes(
                              method,
                            )
                          }
                        />
                        {method}
                      </label>
                    ))}
                </div>
              )}
              {tab === 'Stock rules' && (
                <label className="check">
                  <input
                    name="negative"
                    type="checkbox"
                    defaultChecked={shop?.data.negative}
                  />{' '}
                  Allow negative stock
                </label>
              )}
              {tab === 'Security' && (
                <>
                  <Field label="Offline PIN (4–6 digits)">
                    <input
                      name="pin"
                      pattern="[0-9]{4,6}"
                      inputMode="numeric"
                      type="password"
                      required
                    />
                  </Field>
                  <Field label="Auto-lock after (minutes)">
                    <input
                      name="idle"
                      type="number"
                      min="1"
                      max="480"
                      defaultValue={
                        localStorage.getItem('hardware-idle:' + scope) || '15'
                      }
                      required
                    />
                  </Field>
                  <small>
                    Auto-lock applies once a PIN is set for this device.
                  </small>
                </>
              )}
              <button className="primary">Save settings</button>
            </form>
          )}
          {tab === 'Appearance' && (
            <div className="chips">
              {(['system', 'light', 'dark'] as const).map((t) => (
                <button
                  key={t}
                  className={theme === t ? 'selected' : ''}
                  onClick={() => changeTheme(t)}
                >
                  {t[0].toUpperCase() + t.slice(1)}
                </button>
              ))}
            </div>
          )}
          {tab === 'Language' && (
            <div className="chips">
              <button
                className={language === 'en' ? 'selected' : ''}
                onClick={() => changeLanguage('en')}
              >
                English
              </button>
              <button
                className={language === 'ur' ? 'selected' : ''}
                onClick={() => changeLanguage('ur')}
              >
                اردو
              </button>
            </div>
          )}
          {tab === 'Backup' && <Backup session={session} />}
          {tab === 'Demo data' && (
            <>
              <p>
                Load sample materials, customer accounts and one week of sales.
              </p>
              <div className="actions">
                {scope !== 'demo' ? (
                  <Button primary onClick={openDemo}>
                    Open separate demo workspace
                  </Button>
                ) : isDemo(rows) ? (
                  <button disabled={busy} onClick={() => setConfirm(true)}>
                    Clear demo data
                  </button>
                ) : (
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={() => void demo(false)}
                  >
                    {busy ? 'Loading demo…' : 'Load demo data'}
                  </button>
                )}
              </div>
            </>
          )}
          {tab === 'Staff management' && (
            <StaffManagement rows={rows} session={session} scope={scope} />
          )}
          {tab === 'Bank accounts' && (
            <BankAccounts rows={rows} session={session} />
          )}
          {tab === 'Units and categories' && (
            <>
              <GridTable
                head={['Category', 'Color', 'Status', 'Actions']}
                body={categories.map((c) => [
                  c.data.name,
                  <span
                    className="color-mark"
                    style={{ background: c.data.color }}
                  />,
                  c.data.inactive ? 'Inactive' : 'Active',
                  <Button onClick={() => setCat(c.id)}>Edit</Button>,
                ])}
              />
              <p>
                Standard units include Bag, Kg, Maund, Ton, Piece, Packet, Feet
                and Litre. Add custom units and conversion factors on a product.
              </p>
              <Subcategories categories={categories} session={session} />
            </>
          )}
        </Panel>
      </div>
      {cat !== null && (
        <WorkflowPage
          title={cat ? 'Edit category' : 'Add category'}
          close={() => setCat(null)}
        >
          <form onSubmit={editCat}>
            <Field label="Name">
              <input
                name="name"
                required
                defaultValue={categories.find((c) => c.id === cat)?.data.name}
              />
            </Field>
            <Field label="Color">
              <input
                name="color"
                type="color"
                defaultValue={
                  categories.find((c) => c.id === cat)?.data.color || '#6366f1'
                }
              />
            </Field>
            <label className="check">
              <input
                type="checkbox"
                name="inactive"
                defaultChecked={
                  categories.find((c) => c.id === cat)?.data.inactive
                }
              />{' '}
              Inactive
            </label>
            <button className="primary">Save category</button>
          </form>
        </WorkflowPage>
      )}
      {confirm && (
        <WorkflowPage title="Clear demo data" close={() => setConfirm(false)}>
          <p>Remove the sample records from this workspace?</p>
          <button
            className="primary"
            disabled={busy}
            onClick={() => void demo(true)}
          >
            Clear sample records
          </button>
        </WorkflowPage>
      )}
    </>
  )
}
function Backup({ session }: { session: Session }) {
  const [file, setFile] = useState<File | null>(null),
    [busy, setBusy] = useState(false)
  const perform = async () => {
    if (!file) return
    setBusy(true)
    try {
      await restore(session.db, file)
      toast.success('Backup restored')
      setFile(null)
      window.dispatchEvent(new Event('hardware-sync'))
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <div className="actions">
        <Button
          onClick={() =>
            void backup(session.db).catch((e) => toast.error(e.message))
          }
        >
          <CloudDownload size={17} /> Download JSON backup
        </Button>
        <label className="button file-button">
          <CloudUpload size={17} /> Restore file
          <input
            type="file"
            accept=".json,application/json"
            aria-label="Restore backup file"
            onChange={(e) => {
              setFile(e.target.files?.[0] || null)
              e.target.value = ''
            }}
          />
        </label>
      </div>
      {file && (
        <WorkflowPage title="Restore backup" close={() => setFile(null)}>
          <p>Replace this device’s records with {file.name}?</p>
          <button
            className="primary"
            disabled={busy}
            onClick={() => void perform()}
          >
            Restore records
          </button>
        </WorkflowPage>
      )}
    </>
  )
}
export function Synchronization({
  session,
  online,
  status,
}: {
  session: Session
  online: boolean
  status: string
}) {
  const [query, setQuery] = useState('')
  const queue =
      useLiveQuery(() => session.db.sync_queue.toArray(), [session.db]) || [],
    last = useLiveQuery(
      () => session.db.sync_meta.get('last-sync'),
      [session.db],
    )
  const retry = async () => {
    await session.db.sync_queue.toCollection().modify({ retryAt: 0 })
    window.dispatchEvent(new Event('hardware-sync'))
    toast.info('Sync requested')
  }
  return (
    <>
      <Page
        title="Synchronization"
        subtitle="Review this device, pending changes and backups."
      />
      <Panel title="How synchronization works">
        <p>
          {session.cloud
            ? 'Changes save on this device first. When connected, pending changes upload and this device downloads updates from the cloud workspace.'
            : 'This workspace saves records in this browser. Online means the device has an internet connection. Cloud synchronization requires a connected cloud workspace.'}
        </p>
        <p>
          Download JSON backup saves a copy you can keep separately. Restore
          file replaces this workspace with the contents of that backup.
        </p>
      </Panel>
      <div className="two">
        <Panel
          title="Device status"
          action={
            <Badge tone={online ? 'success' : 'warning'}>
              {online ? 'Online' : 'Offline'}
            </Badge>
          }
        >
          <p>
            <ShieldCheck size={17} />{' '}
            {session.cloud ? status : 'Local workspace'}
          </p>
          <p>
            Device ID <code>{device}</code>
          </p>
          <p>
            Last synced{' '}
            {last?.value
              ? new Date(last.value).toLocaleString('en-PK', {
                  timeZone: 'Asia/Karachi',
                })
              : '—'}
          </p>
          {session.cloud && (
            <Button onClick={() => void retry()}>
              <RefreshCw size={16} /> Retry sync
            </Button>
          )}
        </Panel>
        <Panel title="Backup and restore" action={<DatabaseIcon size={19} />}>
          <p>Download a full copy of the records on this device.</p>
          <Backup session={session} />
        </Panel>
      </div>
      <Panel
        title="Pending changes"
        action={<Badge tone="info">{queue.length}</Badge>}
      >
        <div className="toolbar">
          <SearchInput
            label="Search pending changes"
            value={query}
            onChange={setQuery}
          />
        </div>
        <GridTable
          head={['Batch', 'Records', 'Attempts', 'Status']}
          body={queue
            .filter((r) => matches(query, r.batch, r.error || 'Queued'))
            .map((r) => [
              r.batch.slice(0, 8),
              r.rows.length,
              r.attempts,
              r.error || 'Queued',
            ])}
          empty="All changes on this device are up to date."
        />
      </Panel>
    </>
  )
}
export function Activity({ rows }: { rows: Row[] }) {
  const [query, setQuery] = useState('')
  const [day, setDay] = useState('')
  const events = active(rows, 'audit')
    .filter((row) => !day || shopDay(row.created_at) === day)
    .filter((r) =>
      matches(
        query,
        r.data.status,
        r.data.name,
        r.data.note,
        r.data.ref,
        r.device_id,
        dayLabel(shopDay(r.created_at)),
      ),
    )
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 300)
  return (
    <>
      <Page
        title="Activity log"
        subtitle="Review changes made across this workspace."
      />
      <Panel title="Recent activity">
        <WeekFilter selected={day} setSelected={setDay} />
        <div className="toolbar">
          <SearchInput
            label="Search activity"
            value={query}
            onChange={setQuery}
          />
        </div>
        {events.length ? (
          <div className="timeline">
            {events.map((r) => (
              <details key={r.id}>
                <summary>
                  <span className="avatar">
                    <History size={16} />
                  </span>
                  <div>
                    <strong>
                      {r.data.status} {r.data.name}
                    </strong>
                    <small>
                      {r.data.note || r.data.ref?.slice(0, 8)} ·{' '}
                      {dayLabel(shopDay(r.created_at))} · Device{' '}
                      {r.device_id.slice(0, 8)}
                    </small>
                  </div>
                </summary>
                <div className="form-grid">
                  <pre>{JSON.stringify(r.data.old || {}, null, 2)}</pre>
                  <pre>{JSON.stringify(r.data.after || {}, null, 2)}</pre>
                </div>
              </details>
            ))}
          </div>
        ) : (
          <Empty text="Changes will appear here as you use the app." />
        )}
      </Panel>
    </>
  )
}
