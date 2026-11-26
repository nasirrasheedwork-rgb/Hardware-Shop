import { expect, test } from '@playwright/test'

test('checkout caps split payments and later Udhar collection credits the assigned bank', async ({
  page,
}) => {
  await page.goto('/settings?tab=Bank+accounts')
  for (const name of ['HBL Main', 'Meezan Shop']) {
    await page
      .getByRole('button', { name: 'Add bank account', exact: true })
      .click()
    await page
      .locator('.workflow-page:visible')
      .getByLabel('Account name')
      .fill(name)
    await page.getByRole('button', { name: 'Save bank account' }).click()
    await expect(page.getByRole('cell', { name, exact: true })).toBeVisible()
  }

  await page.keyboard.press('F2')
  const material = page.getByPlaceholder('Search by name or SR…')
  await material.fill('White Chips')
  await material.press('Enter')
  await page.getByRole('button', { name: 'Quick add customer' }).click()
  await page
    .locator('.workflow-page:visible')
    .getByLabel('Name', { exact: true })
    .fill('Bank Test Customer')
  await page
    .locator('.workflow-page:visible')
    .getByRole('button', { name: 'Add customer', exact: true })
    .click()
  await expect(page.getByText('Customer added', { exact: true })).toBeVisible()
  const first = page.getByLabel('Amount received')
  await first.fill('99999')
  await expect(first).toHaveValue('85')
  await expect(page.getByLabel('Split payment')).toHaveCount(0)
  await first.fill('50')
  await page.getByLabel('Split payment').check()
  await page.getByLabel('Second method').selectOption('JazzCash')
  await page.getByLabel('Second amount').fill('99999')
  await expect(page.getByLabel('Second amount')).toHaveValue('35')
  await first.fill('85')
  await expect(page.getByLabel('Second amount')).toHaveCount(0)
  await expect(page.getByLabel('Split payment')).toHaveCount(0)
  await first.fill('50')
  await expect(page.getByLabel('Split payment')).not.toBeChecked()
  await page.getByLabel('Split payment').check()
  await page
    .getByLabel('Second method')
    .selectOption({ label: 'Credit (Udhar)' })
  await page
    .getByLabel('Udhar collection bank')
    .selectOption({ label: 'Meezan Shop' })
  await page.keyboard.press('F8')
  await expect(page.locator('.workflow-page:visible')).toContainText(
    'Udhar collection bank Meezan Shop',
  )
  await expect(
    page
      .locator('.workflow-page:visible')
      .getByRole('row')
      .filter({ has: page.getByRole('cell', { name: 'Balance', exact: true }) })
      .getByRole('cell', { name: 'Rs 35', exact: true }),
  ).toBeVisible()

  await page.getByRole('button', { name: 'Collect Udhar', exact: true }).click()
  const payment = page.locator('.workflow-page:visible')
  await expect(payment.getByLabel('Method')).toHaveValue('Bank')
  const assigned = await payment
    .getByLabel('Bank account')
    .locator('option:checked')
    .textContent()
  expect(assigned).toBe('Meezan Shop')
  await payment.getByLabel('Amount (Rs)').fill('100')
  await expect(payment.getByLabel('Amount (Rs)')).toHaveValue('35')
  await payment.getByRole('button', { name: 'Save payment' }).click()
  await expect(page.locator('.workflow-page:visible')).toContainText(
    'Bank account Meezan Shop',
  )
  await page.getByRole('button', { name: 'Back', exact: true }).click()

  await page
    .getByRole('link', { name: 'Dashboard', exact: true })
    .first()
    .click()
  const bankTabs = page.getByRole('group', { name: 'Bank accounts' })
  await expect(bankTabs.getByRole('button')).toHaveCount(2)
  await bankTabs.getByRole('button', { name: 'Meezan Shop' }).click()
  await expect(page.getByText('Balance Rs 35', { exact: true })).toBeVisible()
  await bankTabs.getByRole('button', { name: 'HBL Main' }).click()
  await expect(page.getByText('Balance Rs 0', { exact: true })).toBeVisible()
  await page
    .getByRole('link', { name: 'Khata and payments', exact: true })
    .click()
  const customerRow = page
    .getByRole('row')
    .filter({ has: page.getByRole('button', { name: 'Bank Test Customer' }) })
  await expect(
    customerRow.getByRole('cell', { name: 'Rs 0', exact: true }),
  ).toBeVisible()
})
