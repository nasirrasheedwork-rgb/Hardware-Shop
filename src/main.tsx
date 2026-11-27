import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import {
  BrowserRouter,
  Link,
  NavLink,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useSearchParams,
} from 'react-router-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Command } from 'cmdk'
import { Toaster, toast } from 'sonner'
import { useLiveQuery } from 'dexie-react-hooks'
import type { User } from '@supabase/supabase-js'
import {
  ArrowLeftRight,
  Banknote,
  BarChart3,
  Bell,
  BookOpen,
  Box,
  ChevronDown,
  ChevronsUpDown,
  Cloud,
  Download,
  Factory,
  FileText,
  History,
  Landmark,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Moon,
  Package,
  PanelLeftClose,
  Plus,
  ReceiptText,
  RefreshCw,
  Search,
  Settings as SettingsIcon,
  ShoppingCart,
  Sun,
  Tags,
  Truck,
  Users,
  Wallet,
} from 'lucide-react'
import {
  active,
  balance,
  device,
  matches,
  money,
  openShop,
  shopDay,
  summarizeStock,
  type Row,
} from './lib/db'
import { demoDataVersion, initializeDemo, seedCategories } from './lib/db/seed'
import { cloud, login, startSync, verifyPin } from './lib/sync'
import {
  staffAccounts,
  staffPinScope,
  staffAccess,
} from './features/system/StaffManagement'
import { Overview } from './features/reports/Overview'
import { Reports } from './features/reports/Reports'
import { Checkout } from './features/sales/Checkout'
import { Documents } from './features/sales/Documents'
import { type Session } from './features/sales/transactions'
import { Inventory, Movements, Rates } from './features/inventory/Inventory'
import { CashBook, Expenses, Parties } from './features/money/Money'
import {
  Activity,
  Settings,
  Synchronization,
  type Theme,
} from './features/system/System'
import {
  Badge,
  Button,
  Field,
  WorkflowHost,
  WorkflowPage,
} from './components/ui'
import '@fontsource-variable/inter'
import '@fontsource/noto-nastaliq-urdu/400.css'
import './style.css'

import { Guide } from './features/system/Guide'

const groups = [
  [
    'Main',
    [
      ['Dashboard', '/', LayoutDashboard],
      ['New sale', '/sale', ShoppingCart],
      ['Sales slips', '/slips', ReceiptText],
      ['Quotations', '/quotes', FileText],
    ],
  ],
  [
    'Inventory',
    [
      ['Products', '/products', Package],
      ['Stock movements', '/movements', ArrowLeftRight],
      ['Purchases', '/purchases', Truck],
      ['Suppliers', '/suppliers', Factory],
      ['Update rates', '/rates', Tags],
    ],
  ],
  [
    'Money',
    [
      ['Khata and payments', '/khata', BookOpen],
      ['Customers', '/customers', Users],
      ['Expenses', '/expenses', Wallet],
      ['Cash book', '/cash', Landmark],
    ],
  ],
  [
    'Insights',
    [
      ['Reports', '/reports', BarChart3],
      ['Activity log', '/activity', History],
    ],
  ],
  [
    'System',
    [
      ['Settings', '/settings', SettingsIcon],
      ['Synchronization', '/sync', RefreshCw],
      ['Shop guide', '/guide', BookOpen],
    ],
  ],
] as const
const navItems = groups.flatMap(([, items]) => [...items])
const ur: Record<string, string> = {
  Dashboard: 'جائزہ',
  'New sale': 'نئی فروخت',
  'Sales slips': 'رسیدیں',
  Quotations: 'تخمینے',
  Products: 'مصنوعات',
  'Stock movements': 'اسٹاک کی نقل و حرکت',
  Purchases: 'خریداری',
  Suppliers: 'سپلائرز',
  'Update rates': 'قیمتیں تبدیل کریں',
  'Khata and payments': 'کھاتہ اور ادائیگیاں',
  Customers: 'گاہک',
  Expenses: 'اخراجات',
  'Cash book': 'کیش بک',
  Reports: 'رپورٹس',
  'Activity log': 'سرگرمی کا ریکارڈ',
  Settings: 'ترتیبات',
  Synchronization: 'ہم وقت سازی',
}
type Mode = 'demo' | 'local' | 'cloud'
interface InstallEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: string }>
}
function App() {
  const [mode, setMode] = useState<Mode>(
      (localStorage.getItem('hardware-mode') as Mode) || 'demo',
    ),
    [user, setUser] = useState<User | null>(null),
    [account, setAccount] = useState(
      localStorage.getItem('hardware-account') || '',
    )
  const [locked, setLocked] = useState(
      () =>
        !!localStorage.getItem(
          'hardware-pin:' + (localStorage.getItem('hardware-mode') || 'demo'),
        ),
    ),
    [switching, setSwitching] = useState(false),
    [initializing, setInitializing] = useState(true)
  const [staff, setStaff] = useState<Row | null>(null)
  const scope = mode === 'cloud' ? account || 'signed-out' : mode
  const db = useMemo(() => openShop(scope), [scope])
  const localStaff =
    useLiveQuery<Row[]>(
      () =>
        mode === 'cloud'
          ? Promise.resolve([])
          : db.records
              .where('kind')
              .equals('settings')
              .toArray()
              .then(staffAccounts),
      [db, mode],
    ) || []
  const session = useMemo<Session>(
    () => ({
      db,
      actor: mode === 'cloud' ? account : staff?.id || device,
      cloud: mode === 'cloud',
      owner: !staff || staffAccess(staff).permissions.includes('admin'),
      permissions: staff ? staffAccess(staff).permissions : undefined,
    }),
    [db, mode, account, staff],
  )
  const pick = (next: Mode) => {
    setStaff(null)
    setMode(next)
    localStorage.setItem('hardware-mode', next)
    setSwitching(false)
    setLocked(
      next === 'cloud' || !!localStorage.getItem('hardware-pin:' + next),
    )
  }
  useEffect(() => {
    let valid = true
    if (mode !== 'cloud') {
      setInitializing(false)
      return
    }
    if (!cloud) {
      setLocked(true)
      setInitializing(false)
      return
    }
    void cloud.auth.getSession().then(({ data }) => {
      if (!valid) return
      const u = data.session?.user
      if (u?.app_metadata.hardware_role === 'owner') {
        setUser(u)
        setAccount(u.id)
        localStorage.setItem('hardware-account', u.id)
      }
      setLocked(true)
      setInitializing(false)
    })
    return () => {
      valid = false
    }
  }, [mode])
  useEffect(() => {
    if (initializing || locked || mode === 'cloud') return
    const initialize = async () => {
      if (mode === 'demo') {
        await initializeDemo(session)
      } else if (!(await db.sync_meta.get('initialized'))) {
        await seedCategories(session)
        await db.sync_meta.put({ key: 'initialized', value: '1' })
      }
    }
    void initialize().catch((error) => toast.error(error.message))
  }, [db, initializing, locked, mode, session])
  useEffect(() => {
    if (locked || !localStorage.getItem('hardware-pin:' + scope)) return
    let timer: number
    const reset = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(
        () => setLocked(true),
        Number(localStorage.getItem('hardware-idle:' + scope) || 15) * 60000,
      )
    }
    const events = ['pointerdown', 'keydown', 'touchstart']
    events.forEach((e) => window.addEventListener(e, reset))
    reset()
    return () => {
      window.clearTimeout(timer)
      events.forEach((e) => window.removeEventListener(e, reset))
    }
  }, [locked, scope])
  const signOut = async () => {
    if (user) await cloud?.auth.signOut()
    if (mode === 'cloud') {
      localStorage.removeItem('hardware-account')
      setAccount('')
    }
    setUser(null)
    setStaff(null)
    setLocked(
      mode === 'cloud' || !!localStorage.getItem('hardware-pin:' + scope),
    )
    setSwitching(!staff)
  }
  const lock = () => {
    if (!localStorage.getItem('hardware-pin:' + scope) && mode !== 'cloud') {
      toast.info('Set a PIN under Settings → Security.')
      return
    }
    setLocked(true)
  }
  if (initializing)
    return (
      <div className="startup">
        <Box /> Opening Hardware ERP…
      </div>
    )
  if (switching || locked || (mode === 'cloud' && !account))
    return (
      <Access
        mode={mode}
        scope={scope}
        choose={pick}
        switching={switching}
        cancel={() => setSwitching(false)}
        staff={localStaff.filter((row) => !row.data.inactive)}
        unlock={(account) => {
          setStaff(account || null)
          setLocked(false)
        }}
        signedIn={(u) => {
          setUser(u)
          setAccount(u.id)
          localStorage.setItem('hardware-account', u.id)
          setLocked(false)
          setSwitching(false)
        }}
      />
    )
  return (
    <Shell
      key={scope + (staff?.id || '')}
      staff={staff}
      session={session}
      mode={mode}
      user={user}
      scope={scope}
      lock={lock}
      changeWorkspace={() => setSwitching(true)}
      signOut={() => void signOut()}
      openDemo={() => pick('demo')}
    />
  )
}
function Access({
  mode,
  scope,
  choose,
  switching,
  cancel,
  unlock,
  signedIn,
  staff,
}: {
  mode: Mode
  scope: string
  choose: (m: Mode) => void
  switching: boolean
  cancel: () => void
  unlock: (account?: Row) => void
  staff: Row[]
  signedIn: (u: User) => void
}) {
  const [busy, setBusy] = useState(false),
    hasPin = !!localStorage.getItem('hardware-pin:' + scope)
  async function submit(e: FormEvent<HTMLFormElement>, pin: boolean) {
    e.preventDefault()
    setBusy(true)
    const f = new FormData(e.currentTarget)
    try {
      if (pin) {
        const staffId = String(f.get('staff') || '')
        const selected = staff.find((row) => row.id === staffId)
        if (staffId && !selected) throw Error('Choose an active staff account.')
        if (
          !(await verifyPin(
            selected ? staffPinScope(scope, selected.id) : scope,
            String(f.get('pin')),
          ))
        )
          throw Error('Incorrect PIN.')
        unlock(selected)
      } else
        signedIn(await login(String(f.get('email')), String(f.get('password'))))
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="access">
      <section className="panel">
        <div className="brand-mark">
          <Box size={23} />
        </div>
        <h1>{switching ? 'Choose a workspace' : 'Unlock Hardware ERP'}</h1>
        {switching ? (
          <>
            <Button primary onClick={() => choose('local')}>
              Open local shop
            </Button>
            <Button onClick={() => choose('demo')}>Try demo</Button>
            {cloud && (
              <Button onClick={() => choose('cloud')}>Sign in to cloud</Button>
            )}
            <Button onClick={cancel}>Back</Button>
          </>
        ) : (
          <>
            {hasPin && (
              <form onSubmit={(e) => void submit(e, true)}>
                {!!staff.length && (
                  <Field label="Sign in as">
                    <select name="staff">
                      <option value="">Owner</option>
                      {staff.map((row) => (
                        <option key={row.id} value={row.id}>
                          {row.data.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                )}
                <Field label="Offline PIN">
                  <input
                    autoFocus
                    name="pin"
                    type="password"
                    inputMode="numeric"
                    required
                  />
                </Field>
                <button className="primary" disabled={busy}>
                  Unlock
                </button>
              </form>
            )}
            {mode === 'cloud' && cloud && (
              <form onSubmit={(e) => void submit(e, false)}>
                <Field label="Email">
                  <input
                    name="email"
                    type="email"
                    autoComplete="username"
                    required
                  />
                </Field>
                <Field label="Password">
                  <input
                    name="password"
                    type="password"
                    autoComplete="current-password"
                    required
                  />
                </Field>
                <button className="primary" disabled={busy}>
                  Sign in
                </button>
              </form>
            )}
            {mode === 'cloud' && (
              <Button onClick={() => choose('local')}>Open local shop</Button>
            )}
          </>
        )}
      </section>
    </main>
  )
}
function Shell({
  staff,
  session,
  mode,
  user,
  scope,
  lock,
  changeWorkspace,
  signOut,
  openDemo,
}: {
  session: Session
  staff: Row | null
  mode: Mode
  user: User | null
  scope: string
  lock: () => void
  changeWorkspace: () => void
  signOut: () => void
  openDemo: () => void
}) {
  const location = useLocation(),
    nav = useNavigate(),
    reduce = useReducedMotion()
  const [workflowHost, setWorkflowHost] = useState<HTMLDivElement | null>(null)
  const [online, setOnline] = useState(navigator.onLine),
    [status, setStatus] = useState('Waiting to sync'),
    [loadingError, setLoadingError] = useState(''),
    [retry, setRetry] = useState(0),
    [collapsed, setCollapsed] = useState(
      localStorage.getItem('hardware-sidebar') === '1',
    ),
    [drawer, setDrawer] = useState(false),
    [palette, setPalette] = useState(false),
    [notifications, setNotifications] = useState(false),
    [profile, setProfile] = useState(false),
    [install, setInstall] = useState<InstallEvent | null>(null)
  const [theme, setTheme] = useState<Theme>(
      (localStorage.getItem('hardware-theme') as Theme) || 'light',
    ),
    [lang, setLang] = useState(
      localStorage.getItem('hardware-language') || 'en',
    )
  const result = useLiveQuery(
    () =>
      session.db.records.toArray().catch((e) => {
        setLoadingError(e.message)
        return []
      }),
    [session.db, retry],
  )
  const init = useLiveQuery(
    () => session.db.sync_meta.get('initialized'),
    [session.db],
  )
  const pending =
    useLiveQuery(() => session.db.sync_queue.count(), [session.db]) || 0
  const rows = result || [],
    shop = active(rows, 'settings').find((r) => r.data.ref === 'shop'),
    demo = mode === 'demo'
  const role = staff ? staffAccess(staff) : undefined
  const canVisit = (path: string) =>
    !role ||
    role.full ||
    role.paths.some(
      (route) =>
        path === route || (route !== '/' && path.startsWith(route + '/')),
    )
  const displayName =
    staff?.data.name || user?.user_metadata.full_name?.split(' ')[0] || 'Owner'
  const inventory = useMemo(() => summarizeStock(rows), [rows]),
    alerts = active(rows, 'product').filter(
      (p) =>
        !p.data.inactive &&
        (inventory.get(p.id)?.qty || 0) <= (p.data.min || 0),
    )
  const today = shopDay()
  const creditAlerts = active(rows, 'customer').filter(
    (r) => r.data.limit && balance(rows, r.id) > r.data.limit,
  )
  const syncError =
    session.cloud &&
    status !== 'Synced' &&
    status !== 'Syncing' &&
    status !== 'Waiting to sync'
  const syncLabel = !online
    ? 'Offline' + (pending ? ' · ' + pending + ' pending' : '')
    : !session.cloud
      ? 'Local workspace'
      : syncError
        ? 'Sync failed'
        : pending
          ? 'Syncing · ' + pending
          : status
  const current =
    navItems.find(([, path]) =>
      path === '/'
        ? location.pathname === '/'
        : location.pathname.startsWith(path),
    )?.[0] || 'Dashboard'
  const t = (s: string) => (lang === 'ur' ? ur[s] || s : s)
  useEffect(() => {
    if (!session.cloud || !user) return
    return startSync(session.db, user, setStatus)
  }, [session.db, session.cloud, user])
  useEffect(() => {
    const connection = () => setOnline(navigator.onLine)
    const keys = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPalette((v) => !v)
      }
      if (e.key === 'F2') {
        e.preventDefault()
        nav('/sale?fresh=' + Date.now())
      }
    }
    const installation = (e: Event) => {
      e.preventDefault()
      setInstall(e as InstallEvent)
    }
    const installed = () => setInstall(null)
    window.addEventListener('online', connection)
    window.addEventListener('offline', connection)
    window.addEventListener('keydown', keys)
    window.addEventListener('beforeinstallprompt', installation)
    window.addEventListener('appinstalled', installed)
    return () => {
      window.removeEventListener('online', connection)
      window.removeEventListener('offline', connection)
      window.removeEventListener('keydown', keys)
      window.removeEventListener('beforeinstallprompt', installation)
      window.removeEventListener('appinstalled', installed)
    }
  }, [nav])
  useEffect(() => {
    const media = matchMedia('(prefers-color-scheme: dark)')
    const sync = () =>
      (document.documentElement.dataset.theme =
        theme === 'system' ? (media.matches ? 'dark' : 'light') : theme)
    sync()
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [theme])
  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = lang === 'ur' ? 'rtl' : 'ltr'
  }, [lang])
  useEffect(() => {
    setPalette(false)
    setNotifications(false)
    setProfile(false)
  }, [location.pathname])
  const chooseTheme = (theme: Theme) => {
    setTheme(theme)
    localStorage.setItem('hardware-theme', theme)
  }
  const chooseLanguage = (lang: string) => {
    setLang(lang)
    localStorage.setItem('hardware-language', lang)
  }
  const toggleSidebar = () => {
    setCollapsed(!collapsed)
    localStorage.setItem('hardware-sidebar', collapsed ? '0' : '1')
  }
  const badges: Record<string, number> = {
    '/products': alerts.length,
    '/sync': pending,
  }
  return (
    <WorkflowHost.Provider value={workflowHost}>
      <div className={'app-shell ' + (collapsed ? 'collapsed' : '')}>
        {drawer && (
          <button
            className="backdrop"
            aria-label="Close navigation"
            onClick={() => setDrawer(false)}
          />
        )}
        <aside className={'sidebar ' + (drawer ? 'open' : '')}>
          <div className="side-brand">
            <Link to="/" onClick={() => setDrawer(false)}>
              <span className="brand-mark">
                <Box size={22} />
              </span>
              <span>
                <b>Hardware ERP</b>
                <small>{shop?.data.name || 'Building Materials ERP'}</small>
              </span>
            </Link>
            <button
              className="icon side-collapse"
              aria-label="Toggle sidebar"
              onClick={toggleSidebar}
            >
              <PanelLeftClose size={17} />
            </button>
          </div>
          {canVisit('/sale') && (
            <Link
              className="primary side-new"
              to="/sale"
              onClick={() => setDrawer(false)}
            >
              <Plus size={18} />
              <span>{t('New sale')}</span>
              <kbd>F2</kbd>
            </Link>
          )}
          <nav className="side-nav">
            {groups
              .filter(([, items]) => items.some(([, path]) => canVisit(path)))
              .map(([title, items]) => (
                <section key={title}>
                  <h2>{title}</h2>
                  {items
                    .filter(([, path]) => canVisit(path))
                    .map(([label, path, Icon]) => (
                      <NavLink
                        end={path === '/'}
                        key={path}
                        to={path}
                        title={t(label)}
                        onClick={() => setDrawer(false)}
                      >
                        <Icon size={17} />
                        <span>{t(label)}</span>
                        {!!badges[path] && (
                          <small
                            className={
                              'nav-count ' + (path === '/products' ? 'red' : '')
                            }
                          >
                            {badges[path]}
                          </small>
                        )}
                      </NavLink>
                    ))}
                </section>
              ))}
          </nav>
          <button className="side-user" onClick={() => setProfile(true)}>
            <span className="avatar">{displayName[0]}</span>
            <span>
              <b>{displayName}</b>
              <small>{role?.label || 'Owner account'}</small>
            </span>
            <ChevronsUpDown size={15} />
          </button>
        </aside>
        <div className="main-shell">
          <header className="topbar">
            <button
              className="icon menu-toggle"
              aria-label="Open navigation"
              onClick={() => setDrawer(true)}
            >
              <Menu size={21} />
            </button>
            <div className="breadcrumb">
              <span>Workspace</span>
              <ChevronDown size={12} />
              <strong>{t(current)}</strong>
            </div>
            <button
              className="global-search"
              aria-label="Search workspace"
              onClick={() => setPalette(true)}
              disabled={!canVisit('/sale')}
            >
              <Search size={17} />
              <span>Search products, customers, invoices…</span>
              <kbd>Ctrl K</kbd>
            </button>
            <div className="top-actions">
              <Link
                to="/sync"
                className={
                  'sync-pill ' +
                  (!online || syncError ? 'offline' : pending ? 'pending' : '')
                }
              >
                <i />
                {syncLabel}
              </Link>
              <span className="top-date">
                {new Intl.DateTimeFormat('en-GB', {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                  timeZone: 'Asia/Karachi',
                }).format(new Date())}
              </span>
              {install && (
                <button
                  onClick={async () => {
                    await install.prompt()
                    await install.userChoice
                    setInstall(null)
                  }}
                >
                  <Download size={16} /> Install app
                </button>
              )}
              <button
                className="icon"
                title="Toggle theme"
                aria-label="Toggle theme"
                onClick={() =>
                  chooseTheme(
                    document.documentElement.dataset.theme === 'dark'
                      ? 'light'
                      : 'dark',
                  )
                }
              >
                {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
              </button>
              <button
                className="icon notification"
                title="Notifications"
                aria-label="Notifications"
                onClick={() => setNotifications(true)}
                disabled={!session.owner}
              >
                <Bell size={18} />
                {alerts.length + creditAlerts.length + Number(syncError) >
                  0 && <i />}
              </button>
              <button
                className="icon top-user"
                aria-label="Account menu"
                onClick={() => setProfile(true)}
              >
                <span className="avatar small">{displayName[0]}</span>
              </button>
            </div>
          </header>
          <main className="content">
            {demo && (
              <div className="demo-strip">
                <span>
                  <span className="demo-dot" /> Demo workspace{' '}
                  <span className="demo-hint">· Sample records</span>
                </span>
                {!staff && (
                  <button onClick={changeWorkspace}>
                    Switch workspace <ChevronDown size={14} />
                  </button>
                )}
              </div>
            )}
            {loadingError ? (
              <div className="panel">
                <p>{loadingError}</p>
                <Button
                  onClick={() => {
                    setLoadingError('')
                    setRetry((r) => r + 1)
                  }}
                >
                  Retry
                </Button>
              </div>
            ) : !result || (demo && init?.value !== demoDataVersion) ? (
              <div className="skeleton" aria-label="Loading shop records" />
            ) : (
              <motion.div
                key={location.pathname}
                initial={reduce ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22 }}
              >
                {canVisit(location.pathname) ? (
                  <Routes>
                    <Route path="/guide" element={<Guide />} />
                    <Route
                      path="/"
                      element={
                        <Overview
                          rows={rows}
                          owner={
                            !staff || !!session.permissions?.includes('reports')
                          }
                          name={displayName}
                        />
                      }
                    />
                    <Route
                      path="/sale"
                      element={
                        <SaleRoute
                          key={location.search}
                          rows={rows}
                          session={session}
                        />
                      }
                    />
                    <Route
                      path="/slips"
                      element={<Documents rows={rows} session={session} />}
                    />
                    <Route
                      path="/quotes"
                      element={
                        <Documents rows={rows} session={session} quotes />
                      }
                    />
                    <Route
                      path="/products"
                      element={<Inventory rows={rows} session={session} />}
                    />
                    <Route
                      path="/movements"
                      element={<Movements rows={rows} />}
                    />
                    <Route
                      path="/purchases"
                      element={
                        <Checkout
                          key={location.search}
                          rows={rows}
                          session={session}
                          mode="purchase"
                        />
                      }
                    />
                    <Route
                      path="/suppliers"
                      element={
                        <Parties
                          rows={rows}
                          session={session}
                          kind="supplier"
                        />
                      }
                    />
                    <Route
                      path="/rates"
                      element={<Rates rows={rows} session={session} />}
                    />
                    <Route
                      path="/khata"
                      element={
                        <Parties
                          rows={rows}
                          session={session}
                          kind="customer"
                          khata
                        />
                      }
                    />
                    <Route
                      path="/customers"
                      element={
                        <Parties
                          rows={rows}
                          session={session}
                          kind="customer"
                        />
                      }
                    />
                    <Route
                      path="/expenses"
                      element={<Expenses rows={rows} session={session} />}
                    />
                    <Route
                      path="/cash"
                      element={<CashBook rows={rows} session={session} />}
                    />
                    <Route
                      path="/reports/:report?"
                      element={<Reports rows={rows} />}
                    />
                    <Route
                      path="/activity"
                      element={<Activity rows={rows} />}
                    />
                    <Route
                      path="/settings"
                      element={
                        <Settings
                          rows={rows}
                          session={session}
                          theme={theme}
                          changeTheme={chooseTheme}
                          scope={scope}
                          language={lang}
                          changeLanguage={chooseLanguage}
                          openDemo={openDemo}
                        />
                      }
                    />
                    <Route
                      path="/sync"
                      element={
                        <Synchronization
                          session={session}
                          online={online}
                          status={status}
                        />
                      }
                    />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                ) : (
                  <Navigate to={role!.paths[0]} replace />
                )}
              </motion.div>
            )}
            <div className="workflow-host" ref={setWorkflowHost} />
          </main>
        </div>
        <nav className="bottom-tabs">
          {[
            ['Dashboard', '/', LayoutDashboard],
            ['New sale', '/sale', ShoppingCart],
            ['Products', '/products', Package],
            ['Khata', '/khata', BookOpen],
          ]
            .filter(([, path]) => canVisit(String(path)))
            .map(([label, path, Icon]) => {
              const TabIcon = Icon as typeof Package
              return (
                <NavLink
                  key={String(path)}
                  end={path === '/'}
                  to={String(path)}
                >
                  <TabIcon size={19} />
                  {t(String(label))}
                </NavLink>
              )
            })}
          <button onClick={() => setDrawer(true)}>
            <Menu size={19} /> More
          </button>
        </nav>
        <AnimatePresence>
          {palette && canVisit('/sale') && (
            <Palette
              allowed={role?.full ? undefined : role?.paths}
              rows={rows}
              close={() => setPalette(false)}
              navigate={nav}
            />
          )}
        </AnimatePresence>
        {notifications && session.owner && (
          <WorkflowPage
            title="Notifications"
            close={() => setNotifications(false)}
          >
            <div className="stack-list">
              {alerts.length > 0 && (
                <Link to="/products" onClick={() => setNotifications(false)}>
                  {alerts.length} products at or below minimum stock
                </Link>
              )}
              {creditAlerts.length > 0 && (
                <Link to="/khata" onClick={() => setNotifications(false)}>
                  {creditAlerts.length} customers above their credit limit
                </Link>
              )}
              {syncError && (
                <Link to="/sync" onClick={() => setNotifications(false)}>
                  Synchronization failure
                </Link>
              )}
              {!alerts.length && !creditAlerts.length && !syncError && (
                <p>You’re all caught up.</p>
              )}
            </div>
          </WorkflowPage>
        )}
        {profile && (
          <WorkflowPage
            title={displayName + ' · Owner'}
            close={() => setProfile(false)}
          >
            <div className="actions">
              <Button
                onClick={() => {
                  setProfile(false)
                  lock()
                }}
              >
                <Lock size={16} /> Lock
              </Button>
              <Button
                onClick={() => chooseTheme(theme === 'dark' ? 'light' : 'dark')}
              >
                <Sun size={16} /> Theme
              </Button>
              {!staff && (
                <Button onClick={changeWorkspace}>
                  <Cloud size={16} /> Switch workspace
                </Button>
              )}
              <Button onClick={signOut}>
                <LogOut size={16} /> Log out
              </Button>
            </div>
          </WorkflowPage>
        )}
      </div>
    </WorkflowHost.Provider>
  )
}
function SaleRoute({ rows, session }: { rows: Row[]; session: Session }) {
  const [params] = useSearchParams()
  return (
    <Checkout
      rows={rows}
      session={session}
      mode={params.get('mode') === 'quote' ? 'quotation' : 'sale'}
    />
  )
}
function Palette({
  allowed,
  rows,
  close,
  navigate,
}: {
  rows: Row[]
  close: () => void
  allowed?: string[]
  navigate: (path: string) => void
}) {
  const [query, set] = useState(''),
    [recent] = useState<string[]>(() =>
      JSON.parse(localStorage.getItem('hardware-recent-search') || '[]'),
    )
  const open = (path: string) => {
    if (allowed && !allowed.includes(path.split('?')[0])) return
    if (query.trim())
      localStorage.setItem(
        'hardware-recent-search',
        JSON.stringify(
          [query, ...recent.filter((q) => q !== query)].slice(0, 5),
        ),
      )
    close()
    navigate(path)
  }
  return (
    <WorkflowPage title="Search workspace" close={close}>
      <Command shouldFilter={false}>
        <Command.Input
          autoFocus
          placeholder="Search materials, parties and invoices…"
          value={query}
          onValueChange={set}
        />
        <Command.List>
          <Command.Empty>No matches.</Command.Empty>
          {!query && recent.length > 0 && (
            <Command.Group heading="Recent searches">
              {recent.map((q) => (
                <Command.Item key={q} onSelect={() => set(q)}>
                  {q}
                </Command.Item>
              ))}
            </Command.Group>
          )}
          <Command.Group heading="Actions">
            {navItems
              .filter(([, path]) => !allowed || allowed.includes(path))
              .filter(([l]) => matches(query, l))
              .slice(0, 8)
              .map(([label, path, Icon]) => (
                <Command.Item key={path} onSelect={() => open(path)}>
                  <Icon size={16} />
                  {label}
                </Command.Item>
              ))}
          </Command.Group>
          {query && (
            <>
              <Command.Group heading="Products">
                {active(rows, 'product')
                  .filter(
                    (p) =>
                      !p.data.inactive &&
                      matches(query, p.data.name, p.data.code),
                  )
                  .slice(0, 8)
                  .map((p) => (
                    <Command.Item
                      key={p.id}
                      onSelect={() => open('/products?product=' + p.id)}
                    >
                      <Package size={16} />
                      {p.data.name} · {money(p.data.units?.[0]?.retail)}
                    </Command.Item>
                  ))}
              </Command.Group>
              <Command.Group heading="Customers">
                {active(rows, 'customer')
                  .filter((p) => matches(query, p.data.name, p.data.phone))
                  .slice(0, 8)
                  .map((p) => (
                    <Command.Item
                      key={p.id}
                      onSelect={() => open('/khata?party=' + p.id)}
                    >
                      <Users size={16} />
                      {p.data.name} · {money(balance(rows, p.id))}
                    </Command.Item>
                  ))}
              </Command.Group>
              <Command.Group heading="Invoices">
                {active(rows, 'sale')
                  .filter((p) => matches(query, p.data.code))
                  .slice(0, 8)
                  .map((p) => (
                    <Command.Item
                      key={p.id}
                      onSelect={() => open('/slips?document=' + p.id)}
                    >
                      <ReceiptText size={16} />
                      {p.data.code} · {money(p.data.total)}
                    </Command.Item>
                  ))}
              </Command.Group>
            </>
          )}
        </Command.List>
      </Command>
    </WorkflowPage>
  )
}
createRoot(document.getElementById('root')!).render(
  <BrowserRouter>
    <App />
    <Toaster richColors position="bottom-right" />
  </BrowserRouter>,
)
