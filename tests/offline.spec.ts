import { expect, test } from '@playwright/test'
test('offline credit sale, receipt, purchase and expense persist on reload', async ({
  page,
  context,
}) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Sales trend' })).toBeVisible()
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await expect
    .poll(() =>
      page.evaluate(() => Boolean(navigator.serviceWorker.controller)),
    )
    .toBe(true)
  await expect(
    page.getByRole('link', { name: 'Products', exact: false }).first(),
  ).toBeVisible()
  await context.setOffline(true)
  await page.keyboard.press('F2')
  await page.getByPlaceholder('Search by name or SR…').fill('White Chips')
  await page.getByPlaceholder('Search by name or SR…').press('Enter')
  await page
    .getByRole('combobox')
    .first()
    .selectOption({ label: 'Ahmed Builders (Demo)' })
  await page
    .getByRole('button', { name: 'Credit (Udhar)', exact: true })
    .click()
  await page.keyboard.press('F8')
  await expect(
    page.locator('.workflow-page:visible, dialog:modal'),
  ).toContainText('Ahmed Builders')
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Close', exact: true })
    .click()
  await page.getByRole('link', { name: 'Khata and payments' }).click()
  await page
    .getByRole('row')
    .filter({
      has: page.getByRole('button', {
        name: 'Ahmed Builders (Demo)',
        exact: true,
      }),
    })
    .getByRole('button', { name: 'Payment', exact: true })
    .click()
  const payment = page.getByRole('dialog', { name: 'Record payment' })
  await expect(
    payment.getByText('Ahmed Builders (Demo)', { exact: true }),
  ).toBeVisible()
  await expect(
    payment.getByRole('combobox', { name: 'Account', exact: true }),
  ).toHaveCount(0)
  await payment.getByLabel('Udhar invoice').selectOption('')
  const paymentAmount = payment.getByLabel('Amount (Rs)')
  const max = await paymentAmount.getAttribute('max')
  expect(Number(max)).toBeGreaterThan(85)
  await paymentAmount.fill('99999999')
  await expect(paymentAmount).toHaveValue(max!)
  await paymentAmount.fill(max!)
  await payment.getByRole('button', { name: 'Save payment' }).click()
  await expect(
    page.getByRole('region', { name: 'Slip details' }),
  ).toContainText('Payment receipt')
  const receipt = page.getByRole('region', { name: 'Slip details' })
  await expect(
    receipt.getByRole('row', { name: /^Invoice / }).first(),
  ).toHaveClass('receipt-invoice-row')
  for (const text of [
    'Whole Udhar account',
    'White Chips',
    'Paid at purchase',
    'Udhar payment date',
    'Udhar balance before payment',
    'Udhar balance remaining',
    'Udhar paid in full',
  ])
    await expect(receipt).toContainText(text)
  await expect(page).toHaveURL((url) => url.pathname === '/khata')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('link', { name: 'Purchases', exact: true }).click()
  await page.getByPlaceholder('Search by name or SR…').fill('White Chips')
  await page.getByPlaceholder('Search by name or SR…').press('Enter')
  await page
    .getByRole('combobox')
    .first()
    .selectOption({ label: 'Al Noor Materials (Demo)' })
  await page.keyboard.press('F8')
  await expect(
    page.locator('.workflow-page:visible, dialog:modal'),
  ).toContainText('Al Noor Materials')
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Close', exact: true })
    .click()
  await page.getByRole('link', { name: 'Expenses', exact: true }).click()
  await page.getByRole('button', { name: 'Add expense', exact: true }).click()
  const expense = page.locator('.workflow-page:visible, dialog:modal')
  await expense.getByLabel('Amount').fill('100')
  await expense.getByLabel('Note').fill('Offline repair')
  await expense.getByRole('button', { name: 'Save expense' }).click()
  await expect(page.getByRole('cell', { name: 'Offline repair' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('cell', { name: 'Offline repair' })).toBeVisible()
  await expect(
    page.getByRole('link', { name: 'Offline', exact: true }),
  ).toBeVisible()
})
