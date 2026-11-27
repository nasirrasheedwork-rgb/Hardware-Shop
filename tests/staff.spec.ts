import { expect, test } from '@playwright/test'

test('owner creates staff and stock viewer cannot open owner or sales screens', async ({
  page,
}) => {
  await page.goto('/settings?tab=Security')
  await page.getByLabel(/^Offline PIN/).fill('2836')
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect(page.getByText('PIN and auto-lock saved')).toBeVisible()
  await page
    .getByRole('button', { name: 'Staff management', exact: true })
    .click()
  await page.getByRole('button', { name: 'Add staff account' }).click()
  await page.getByLabel('Staff name').fill('Warehouse Staff')
  const editor = page.getByRole('dialog', { name: 'Add staff account' })
  await expect(editor.getByRole('button', { name: 'Close' })).toBeVisible()
  await page.getByLabel('Role name').fill('Warehouse access')
  const all = page.getByLabel('Select all permissions')
  await all.check()
  await expect(page.getByLabel('Sales and quotations')).toBeChecked()
  await all.uncheck()
  await expect(page.getByLabel('Sales and quotations')).not.toBeChecked()
  await page.getByLabel('View products', { exact: true }).check()
  await page.getByLabel('View stock movements', { exact: true }).check()
  const pin = page.getByLabel('Staff PIN', { exact: true })
  await pin.fill('7461')
  await editor.getByRole('button', { name: 'Show PIN' }).click()
  await expect(pin).toHaveAttribute('type', 'text')
  await editor.getByRole('button', { name: 'Hide PIN' }).click()
  await expect(pin).toHaveAttribute('type', 'password')
  await page.getByRole('button', { name: 'Save staff account' }).click()
  await expect(
    page.getByRole('cell', { name: 'Warehouse Staff', exact: true }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Account menu' }).click()
  await page.getByRole('button', { name: 'Lock', exact: true }).click()
  await page
    .locator('select[name=staff]')
    .selectOption({ label: 'Warehouse Staff' })
  await page.getByLabel('Offline PIN').fill('7461')
  await page.getByRole('button', { name: 'Unlock' }).click()
  await expect(page).toHaveURL((url) => url.pathname === '/products')
  await expect(
    page.getByRole('link', { name: 'Stock movements' }),
  ).toBeVisible()
  await expect(
    page.getByRole('link', { name: 'Settings', exact: true }),
  ).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Add product' })).toHaveCount(0)
  await page.keyboard.press('F2')
  await expect(page).toHaveURL((url) => url.pathname === '/products')
})
