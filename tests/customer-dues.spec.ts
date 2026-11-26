import { expect, test } from '@playwright/test'

test('customer dues default to All and weekday and calendar filters use an exact date', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-11-26T07:00:00Z'))
  await page.goto('/')
  const card = page
    .locator('section')
    .filter({
      has: page.getByRole('heading', { name: 'Top customers by amount due' }),
    })
  const days = card.getByRole('group', { name: 'Day of week' })
  const all = card.getByRole('button', { name: 'All', exact: true })
  const calendar = card.getByLabel('Custom date')
  await expect(all).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByText('23-11-2026 to 29-11-2026')).toBeVisible()
  await expect(days.getByRole('button')).toHaveCount(7)
  await expect(
    card.getByRole('link', { name: 'Hassan Traders (Demo)' }),
  ).toBeVisible()

  await days.getByRole('button', { name: 'Mon 23-11-2026' }).click()
  await expect(calendar).toHaveValue('2026-11-23')
  await expect(card.getByText('Net amount due on 23-11-2026')).toBeVisible()
  await expect(card.locator('.stack-list a')).toHaveText([
    'Ahmed Builders (Demo)',
    'Usman & Sons (Demo)',
  ])
  await expect(card.locator('.stack-list strong')).toHaveText([
    'Rs 1,779',
    'Rs 1,338',
  ])

  await calendar.fill('2026-11-19')
  await expect(card.getByText('16-11-2026 to 22-11-2026')).toBeVisible()
  await expect(
    days.getByRole('button', { name: 'Thu 19-11-2026' }),
  ).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByText('Net amount due on 19-11-2026')).toBeVisible()
  await calendar.fill('2026-11-18')
  await expect(
    card.getByText('No customers have a net amount due from this date.'),
  ).toBeVisible()
  await all.click()
  await expect(calendar).toHaveValue('')
  await expect(
    card.getByRole('link', { name: 'Hassan Traders (Demo)' }),
  ).toBeVisible()
  await card.getByRole('button', { name: 'Next week' }).click()
  await expect(card.getByText('23-11-2026 to 29-11-2026')).toBeVisible()
  await expect(all).toHaveAttribute('aria-pressed', 'true')
})
