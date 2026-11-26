import { expect, test } from '@playwright/test'

test('Sales slips find customers by product and filter by business day', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-11-26T07:00:00Z'))
  await page.goto('/slips')
  const search = page.getByRole('textbox', { name: 'Search slips' })
  await search.fill('D-301')
  await expect(
    page.getByRole('cell', { name: 'White Chips No. 0 (Demo)' }).first(),
  ).toBeVisible()
  await expect(
    page.getByRole('cell', { name: 'Imran Mason (Demo)' }).first(),
  ).toBeVisible()
  await search.fill('white chips imran')
  await expect(
    page.getByRole('cell', { name: 'Imran Mason (Demo)' }).first(),
  ).toBeVisible()
  await expect(
    page.getByRole('cell', { name: 'Hassan Traders (Demo)' }),
  ).toHaveCount(0)
  await search.fill('Bilal Khan')
  await expect(
    page.getByRole('cell', { name: 'Bilal Khan (Demo)' }).first(),
  ).toBeVisible()
  await search.clear()
  await page.getByRole('button', { name: 'Today', exact: true }).click()
  await expect(page.getByRole('cell', { name: 'Thu 26-11-2026' })).toHaveCount(
    3,
  )
  await expect(page.getByRole('cell', { name: 'Wed 25-11-2026' })).toHaveCount(
    0,
  )
  await expect(
    page.getByRole('button', { name: 'THU-26-11-HE01' }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'All dates', exact: true }).click()
  await expect(page.getByRole('cell', { name: 'Wed 25-11-2026' })).toHaveCount(
    3,
  )
})
