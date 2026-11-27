import { expect, test } from '@playwright/test'

test('demo bank tabs show sample incoming and outgoing payments', async ({
  page,
}) => {
  await page.goto('/')
  const tabs = page.getByRole('group', { name: 'Bank accounts' })
  const table = page.getByRole('table').filter({
    has: page.getByRole('columnheader', { name: 'Money in' }),
  })
  for (const name of ['HBL (Demo)', 'MCB (Demo)', 'Meezan Bank (Demo)']) {
    await tabs.getByRole('button', { name, exact: true }).click()
    await expect(
      table.locator('tbody td:nth-child(3)').filter({ hasText: /Rs/ }),
    ).toHaveCount(1)
    await expect(
      table.locator('tbody td:nth-child(4)').filter({ hasText: /Rs/ }),
    ).toHaveCount(1)
  }
  await page.reload()
  await expect(table.getByRole('row')).toHaveCount(3)
})

test('checkout caps split payments and later Udhar collection credits the assigned bank', async ({
  page,
}) => {
  await page.goto('/settings?tab=Bank+accounts')
  for (const name of ['HBL (Demo)', 'MCB (Demo)', 'Meezan Bank (Demo)']) {
    await expect(page.getByRole('cell', { name, exact: true })).toBeVisible()
  }
  for (const name of ['HBL Main', 'Meezan Shop']) {
    await page
      .getByRole('button', { name: 'Add bank account', exact: true })
      .click()
    await page
      .locator('.workflow-page:visible, dialog:modal')
      .getByLabel('Account name')
      .fill(name)
    await page.getByRole('button', { name: 'Save bank account' }).click()
    await expect(page.getByRole('cell', { name, exact: true })).toBeVisible()
  }

  await page.keyboard.press('F2')
  const material = page.getByPlaceholder('Search by name or SR…')
  await material.fill('White Chips')
  await material.press('Enter')
  await page
    .getByRole('button', { name: 'Credit (Udhar)', exact: true })
    .click()
  await page.keyboard.press('F8')
  await expect(
    page.getByRole('heading', { name: 'Customer details required for Udhar' }),
  ).toBeVisible()
  await expect(page).toHaveURL((url) => url.pathname === '/sale')
  await expect(
    page
      .locator('.workflow-page:visible, dialog:modal')
      .getByLabel('Phone', { exact: true }),
  ).toHaveAttribute('required', '')

  await page
    .locator('.workflow-page:visible, dialog:modal')
    .getByLabel('Name', { exact: true })
    .fill('Bank Test Customer')
  await page
    .locator('.workflow-page:visible, dialog:modal')
    .getByLabel('Phone', { exact: true })
    .fill('03000000000')
  await page
    .locator('.workflow-page:visible, dialog:modal')
    .getByRole('button', { name: 'Add customer', exact: true })
    .click()
  await expect(page.getByText('Customer added', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Cash', exact: true }).click()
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
  await expect(
    page.locator('.workflow-page:visible, dialog:modal'),
  ).toContainText('Udhar collection bank Meezan Shop')
  await expect(
    page
      .locator('.workflow-page:visible, dialog:modal')
      .getByRole('row')
      .filter({ has: page.getByRole('cell', { name: 'Balance', exact: true }) })
      .getByRole('cell', { name: 'Rs 35', exact: true }),
  ).toBeVisible()

  await page.getByRole('button', { name: 'Collect Udhar', exact: true }).click()
  const payment = page.getByRole('dialog', { name: 'Record payment' })
  await expect(payment.getByLabel('Method')).toHaveValue('Bank')
  const assigned = await payment
    .getByLabel('Bank account')
    .locator('option:checked')
    .textContent()
  expect(assigned).toBe('Meezan Shop')
  await payment.getByLabel('Amount (Rs)').fill('100')
  await expect(payment.getByLabel('Amount (Rs)')).toHaveValue('35')
  await payment.getByRole('button', { name: 'Save payment' }).click()
  const receipt = page.getByRole('region', { name: 'Slip details' })
  await expect(receipt).toContainText('Bank account Meezan Shop')
  for (const text of [
    'White Chips',
    'Already paid',
    'Udhar paid in full',
    'Udhar payment date',
    'Invoice balance after payment',
  ])
    await expect(receipt).toContainText(text)
  await expect(receipt.getByRole('row', { name: /^Invoice [A-Z]{3}-/ })).toHaveClass(
    'receipt-invoice-row',
  )
  await expect(
    receipt.getByRole('row', { name: /^Already paid Cash/ }),
  ).toContainText('Rs 50')
  await page.getByRole('button', { name: 'Back', exact: true }).click()

  await page
    .getByRole('link', { name: 'Dashboard', exact: true })
    .first()
    .click()
  const bankTabs = page.getByRole('group', { name: 'Bank accounts' })
  await expect(bankTabs.getByRole('button')).toHaveCount(5)
  await bankTabs.getByRole('button', { name: 'Meezan Shop' }).click()
  await expect(page.getByText('Balance Rs 35', { exact: true })).toBeVisible()
  await bankTabs.getByRole('button', { name: 'HBL Main' }).click()
  await expect(page.getByText('Balance Rs 0', { exact: true })).toBeVisible()
  await page
    .getByRole('link', { name: 'Khata and payments', exact: true })
    .click()
  await expect(
    page.getByRole('button', { name: 'Bank Test Customer', exact: true }),
  ).toHaveCount(0)
  await page.getByRole('link', { name: 'Customers', exact: true }).click()
  const customerRow = page
    .getByRole('row')
    .filter({ has: page.getByRole('button', { name: 'Bank Test Customer' }) })
  await expect(
    customerRow.getByRole('cell', { name: 'Rs 0', exact: true }),
  ).toBeVisible()
})
