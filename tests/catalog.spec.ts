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
  const product = page.getByRole('region', { name: 'Add product' })
  await product
    .getByLabel('Product name 1', { exact: true })
    .fill('Fast-setting cement')
  await product.getByLabel('SR number 1', { exact: true }).fill('FAST-1')
  await product
    .getByLabel('Category 1', { exact: true })
    .selectOption({ label: 'Cement' })
  await product
    .getByLabel('Subcategory 1', { exact: true })
    .selectOption({ label: 'High early strength' })
  await product.getByLabel('Driver name').fill('Ali')
  await product.getByLabel('Quantity to add 1').fill('12')
  await product.getByLabel('Weight (kg) 1').fill('600')
  await product.getByRole('button', { name: 'Add custom field' }).click()
  await product.getByLabel('Field name').fill('Delivery reference')
  await product.getByLabel('Field value').fill('TRK-42')
  await page.keyboard.press('F8')
  await expect(page.getByText('Product saved', { exact: true })).toBeVisible()
  await page
    .getByLabel('subcategory', { exact: true })
    .selectOption({ label: 'High early strength' })
  await expect(
    page.getByRole('button', { name: /Fast-setting cement/ }),
  ).toBeVisible()
  await page.getByRole('button', { name: /Fast-setting cement/ }).click()
  await expect(page.getByText('Driver name Ali')).toBeVisible()
  await expect(page.getByText('Weight 600 kg')).toBeVisible()
  await expect(page.getByText('TRK-42')).toBeVisible()
  await page.goto('/products?action=add')
  const lookup = product.getByLabel('Product name 1')
  await expect(lookup).toBeFocused()
  const row = lookup.locator('xpath=ancestor::tr')
  const height = (await row.boundingBox())?.height
  await page.keyboard.type('FAST-1')
  await expect(
    page.getByRole('listbox', { name: 'Matching products' }),
  ).toBeVisible()
  expect((await row.boundingBox())?.height).toBe(height)
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(lookup).toBeFocused()
  await expect(
    page.getByRole('listbox', { name: 'Matching products' }),
  ).toBeHidden()
  await page.keyboard.press('ArrowRight')
  await expect(product.getByLabel('SR number 1')).toBeFocused()
  await expect(
    product.getByRole('cell', { name: '12', exact: true }),
  ).toBeVisible()
  await product.getByLabel('Quantity to add 1').fill('3')
  await product.getByLabel('Quantity to add 1').press('ArrowDown')
  await expect(product.getByLabel('Product name 2')).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(lookup).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(product.getByLabel('Product name 2')).toBeFocused()
  await page.keyboard.type('Second cement')
  await product.getByLabel('SR number 2').fill('FAST-2')
  await product
    .getByLabel('Category 2', { exact: true })
    .selectOption({ label: 'Cement' })
  await product.getByLabel('Quantity to add 2').fill('5')
  await page.keyboard.press('F8')
  await expect(product).toHaveCount(0)
  await expect(
    page.getByRole('row', { name: /Fast-setting cement/ }),
  ).toContainText('15 Bag')
  await expect(page.getByRole('row', { name: /Second cement/ })).toContainText(
    '5 Bag',
  )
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
