import { expect, test } from '@playwright/test'

test('subcategory edits persist and configured payment methods reach checkout', async ({
  page,
}) => {
  await page.goto('/settings?tab=Units+and+categories')
  await page.getByLabel('Subcategory parent').selectOption({ label: 'Cement' })
  await page
    .getByRole('button', { name: 'Add subcategory', exact: true })
    .click()
  await page
    .locator('.workflow-page:visible, dialog:modal')
    .getByLabel('Name')
    .fill('High strength')
  await page.getByRole('button', { name: 'Save subcategory' }).click()
  await expect(
    page.getByRole('cell', { name: 'High strength', exact: true }),
  ).toBeVisible()
  await page
    .getByRole('button', { name: 'Edit High strength', exact: true })
    .click()
  await page
    .locator('.workflow-page:visible, dialog:modal')
    .getByLabel('Name')
    .fill('High early strength')
  await page.getByRole('button', { name: 'Save subcategory' }).click()
  await expect(
    page.getByRole('cell', { name: 'High early strength', exact: true }),
  ).toBeVisible()
  await page.goto('/products')
  await page.getByRole('button', { name: 'Add product', exact: true }).click()
  const product = page.getByRole('dialog', { name: 'Add product' })
  await product.getByLabel('Name', { exact: true }).fill('Fast-setting cement')
  await product.getByLabel('SR number', { exact: true }).fill('FAST-1')
  await product
    .locator('select[name="category"]')
    .selectOption({ label: 'Cement' })
  await product
    .getByLabel('Subcategory', { exact: true })
    .selectOption({ label: 'High early strength' })
  await product
    .getByRole('button', { name: 'Save product', exact: true })
    .click()
  await expect(page.getByText('Product saved', { exact: true })).toBeVisible()
  await page
    .getByLabel('subcategory', { exact: true })
    .selectOption({ label: 'High early strength' })
  await expect(
    page.getByRole('button', { name: /Fast-setting cement/ }),
  ).toBeVisible()
  await page.goto('/settings?tab=Payment+methods')

  await page.getByLabel('JazzCash', { exact: true }).uncheck()
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect(page.getByText('Settings saved', { exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('JazzCash', { exact: true })).not.toBeChecked()
  await page.keyboard.press('F2')
  await expect(
    page.getByRole('button', { name: 'Cash', exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'JazzCash', exact: true }),
  ).toHaveCount(0)
})
