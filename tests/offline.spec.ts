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
  await page.getByLabel('Amount received').fill('10')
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
    'Already paid',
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

test('checkout selects a product, edits a grid row, and saves using keys', async ({
  page,
}) => {
  await page.goto('/sale')
  const search = page.getByPlaceholder(/Search by name or SR/)
  await expect(search).toBeFocused()
  await search.click()
  await expect(page.locator('.invoice-product-results')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.keyboard.type('Chips')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  const selected = page.locator('.picker-row[aria-pressed=true] b')
  const product = await selected.textContent()
  expect(product).toBeTruthy()
  await page.keyboard.press('Enter')
  const table = page.getByRole('table', { name: 'Invoice items' })
  const row = table.getByRole('row').filter({
    has: page.getByRole('rowheader', { name: product!, exact: true }),
  })
  await expect(row).toHaveCount(1)
  await expect(row.getByRole('rowheader')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(row.getByLabel('Unit')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(row.getByRole('spinbutton', { name: 'Quantity' })).toBeFocused()
  await page.keyboard.type('2')
  await expect(row.getByRole('spinbutton', { name: 'Quantity' })).toHaveValue(
    '2',
  )
  await page.keyboard.press('F4')
  await expect(search).toHaveValue('')
  await page.keyboard.type(product!)
  await page.keyboard.press('Enter')
  await expect(row).toHaveCount(2)
  await expect(row.last().getByRole('rowheader')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(search).toBeFocused()
  await expect(search).toHaveValue('')
  await page.keyboard.press('ArrowUp')
  await expect(row.last().getByRole('rowheader')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(row.last().getByLabel('Unit')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect(row.last().getByLabel('Rate', { exact: true })).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(row.last().getByLabel('Line discount')).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(row.first().getByLabel('Line discount')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(row.last().getByLabel('Line discount')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(search).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Enter')
  await expect(search).toBeFocused()
  await page.keyboard.type('Damp Proof Sheet')
  await page.keyboard.press('Enter')
  const replacement = table.getByRole('row').filter({
    has: page.getByRole('rowheader', {
      name: 'Damp Proof Sheet (Demo)',
      exact: true,
    }),
  })
  await expect(row).toHaveCount(1)
  await expect(replacement.getByRole('rowheader')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.type('700')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.type('25')
  await expect(replacement).toContainText('Rs 675')
  await page.keyboard.press('F8')
  const slip = page.getByRole('dialog')
  await expect(slip).toContainText(product!)
  await page.keyboard.press('Escape')
  await expect(slip).toHaveCount(0)
})

test('inventory opens products and edits the rate table using arrow keys', async ({
  page,
}) => {
  await page.goto('/products')
  const search = page.getByPlaceholder(/Search by name, SR or brand/)
  await search.fill('Chips')
  await search.press('ArrowDown')
  const materials = page.locator('.keyboard-table tbody button')
  await expect(materials.first()).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(materials.nth(1)).toBeFocused()
  const name = await materials.nth(1).locator('strong').innerText()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
  await page.keyboard.press('Escape')

  await page.goto('/rates')
  await page.getByLabel('Search materials or SR').fill('White Chips')
  const fields = page.locator('.keyboard-table tbody input')
  await fields.first().focus()
  await page.keyboard.press('ArrowRight')
  await expect(fields.nth(1)).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(fields.nth(5)).toBeFocused()
  await page.keyboard.type('123')
  await expect(fields.nth(5)).toHaveValue('123')
  await page.keyboard.press('F8')
  await expect(page.getByText('Rates saved.', { exact: true })).toBeVisible()
  await page.reload()
  await page.getByLabel('Search materials or SR').fill('White Chips')
  await expect(fields.nth(5)).toHaveValue('123')
})
