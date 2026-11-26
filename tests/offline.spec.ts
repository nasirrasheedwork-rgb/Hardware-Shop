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
  await expect(page.locator('.workflow-page:visible')).toContainText(
    'Ahmed Builders',
  )
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('link', { name: 'Khata and payments' }).click()
  await page
    .getByRole('button', { name: 'Record payment', exact: true })
    .click()
  const payment = page.locator('.workflow-page:visible')
  await payment
    .getByRole('combobox')
    .first()
    .selectOption({ label: 'Ahmed Builders (Demo)' })
  await payment.getByLabel('Amount (Rs)').fill('85')
  await payment.getByRole('button', { name: 'Save payment' }).click()
  await expect(page.locator('.workflow-page:visible')).toContainText(
    'Payment receipt',
  )
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('link', { name: 'Purchases', exact: true }).click()
  await page.getByPlaceholder('Search by name or SR…').fill('White Chips')
  await page.getByPlaceholder('Search by name or SR…').press('Enter')
  await page
    .getByRole('combobox')
    .first()
    .selectOption({ label: 'Al Noor Materials (Demo)' })
  await page.keyboard.press('F8')
  await expect(page.locator('.workflow-page:visible')).toContainText(
    'Al Noor Materials',
  )
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('link', { name: 'Expenses', exact: true }).click()
  await page.getByRole('button', { name: 'Add expense', exact: true }).click()
  const expense = page.locator('.workflow-page:visible')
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
