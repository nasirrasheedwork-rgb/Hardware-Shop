import { shopDay } from '../../lib/db'

export const shift = (day: string, delta: number) => {
  const d = new Date(day + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + delta)
  return shopDay(d)
}
