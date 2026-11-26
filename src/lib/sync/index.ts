import { createClient, type User } from '@supabase/supabase-js'
import { device, shopDay, type Database, type Row } from '../db'
const url = import.meta.env.VITE_SUPABASE_URL,
  key = import.meta.env.VITE_SUPABASE_ANON_KEY
export const cloud = url && key ? createClient(url, key) : null
export async function login(email: string, password: string) {
  if (!cloud) throw Error('Supabase is not configured.')
  const { data, error } = await cloud.auth.signInWithPassword({
    email,
    password,
  })
  if (error) throw Error(error.message)
  if (!data.user || data.user.app_metadata.hardware_role !== 'owner') {
    await cloud.auth.signOut()
    throw Error('This account has no Hardware ERP owner access.')
  }
  return data.user
}
export function startSync(
  db: Database,
  user: User,
  update: (s: string) => void,
) {
  let running = false,
    stop = false
  async function run() {
    if (running || stop || !navigator.onLine || !cloud) return
    const client = cloud
    running = true
    update('Syncing')
    try {
      for (const entry of await db.sync_queue.orderBy('seq').toArray()) {
        if (stop || entry.retryAt > Date.now()) break
        const { error } = await client.rpc('hardware_push', {
          p_batch: entry.batch,
          p_rows: entry.rows,
        })
        if (error) {
          await db.sync_queue.update(entry.seq!, {
            attempts: entry.attempts + 1,
            retryAt: Date.now() + Math.min(300000, 2000 * 2 ** entry.attempts),
            error: error.message,
          })
          throw Error(error.message)
        }
        await db.transaction('rw', db.records, db.sync_queue, async () => {
          for (const record of entry.rows) {
            const latest = await db.records.get(record.id)
            if (
              latest?.updated_at === record.updated_at &&
              latest.device_id === device
            )
              await db.records.update(record.id, { synced: true })
          }
          await db.sync_queue.delete(entry.seq!)
        })
      }
      let cursor = (await db.sync_meta.get('cursor'))?.value || '0'
      while (!stop) {
        const { data, error } = await client.rpc('hardware_pull', {
          p_after: cursor,
        })
        if (error) throw Error(error.message)
        const batch = data as { version: string; record: Row }[]
        if (!batch.length) break
        await db.transaction('rw', db.records, db.sync_meta, async () => {
          for (const entry of batch) {
            const r = entry.record,
              local = await db.records.get(r.id)
            if (
              !local ||
              r.updated_at > local.updated_at ||
              (r.updated_at === local.updated_at &&
                r.device_id >= local.device_id)
            )
              await db.records.put({ ...r, synced: true })
          }
          cursor = batch[batch.length - 1].version
          await db.sync_meta.put({ key: 'cursor', value: cursor })
        })
      }
      const today = shopDay(),
        last = (await db.sync_meta.get('cloud-backup'))?.value
      if (last !== today && !stop) {
        const { error } = await client.rpc('hardware_snapshot')
        if (error) throw Error(error.message)
        await db.sync_meta.put({ key: 'cloud-backup', value: today })
      }
      await db.sync_meta.put({
        key: 'last-sync',
        value: new Date().toISOString(),
      })
      update('Synced')
    } catch (e) {
      update(e instanceof Error ? e.message : 'Sync failed')
    } finally {
      running = false
    }
  }
  const timer = setInterval(run, 60000)
  window.addEventListener('online', run)
  void run()
  const wake = () => {
    void run()
  }
  window.addEventListener('hardware-sync', wake)
  return () => {
    stop = true
    clearInterval(timer)
    window.removeEventListener('online', run)
    window.removeEventListener('hardware-sync', wake)
  }
}
async function pinHash(pin: string, salt: string) {
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(pin),
    'PBKDF2',
    false,
    ['deriveBits'],
  )
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: encoder.encode(salt),
      iterations: 600000,
    },
    key,
    256,
  )
  return Array.from(new Uint8Array(bits), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('')
}
export async function savePin(scope: string, pin: string) {
  if (!/^\d{4,6}$/.test(pin)) throw Error('Enter a 4–6 digit PIN.')
  const salt = crypto.randomUUID()
  localStorage.setItem(
    'hardware-pin:' + scope,
    JSON.stringify({ salt, hash: await pinHash(pin, salt) }),
  )
}
export async function verifyPin(scope: string, pin: string) {
  const raw = localStorage.getItem('hardware-pin:' + scope)
  if (!raw) return false
  const key = 'hardware-pin-delay:' + scope
  if (Number(localStorage.getItem(key) || 0) > Date.now())
    throw Error('Wait 10 seconds between attempts.')
  localStorage.setItem(key, String(Date.now() + 10000))
  const { salt, hash } = JSON.parse(raw)
  if ((await pinHash(pin, salt)) !== hash) return false
  localStorage.removeItem(key)
  return true
}
