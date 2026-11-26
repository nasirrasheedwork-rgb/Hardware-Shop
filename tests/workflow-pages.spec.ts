import { expect, test } from '@playwright/test'

test('product and customer records open as pages and can be searched', async ({
  page,
}) => {
  await page.goto('/products')
  await page.getByPlaceholder('Search by name, SR or brand…').fill('Maple Leaf')
  await page.getByRole('button', { name: /Maple Leaf White/ }).click()
  const product = page.getByRole('region', { name: 'Maple Leaf White (Demo)' })
  await expect(product.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page).toHaveURL(/products\?product=/)
  await expect(
    page.getByRole('heading', { name: 'Product catalog' }),
  ).toHaveCount(0)
  await expect(page.locator('dialog')).toHaveCount(0)
  await product
    .getByRole('searchbox', { name: 'Search product records' })
    .fill('opening')
  await expect(
    product.getByRole('cell', { name: 'opening', exact: true }),
  ).toBeVisible()
  await product.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(
    page.getByPlaceholder('Search by name, SR or brand…'),
  ).toHaveValue('Maple Leaf')

  await page.getByRole('link', { name: 'Update rates', exact: true }).click()
  await page
    .getByRole('searchbox', { name: 'Search materials or SR' })
    .fill('D-104')
  await expect(
    page.getByRole('cell', { name: 'Maple Leaf White (Demo)' }),
  ).toBeVisible()
  await expect(
    page.getByRole('cell', { name: 'Lucky OPC (Demo)' }),
  ).toHaveCount(0)

  await page
    .getByRole('link', { name: 'Khata and payments', exact: true })
    .click()
  await page
    .getByRole('button', { name: 'Ahmed Builders (Demo)', exact: true })
    .first()
    .click()
  const account = page.getByRole('region', { name: 'Ahmed Builders (Demo)' })
  await expect(account.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(
    account.getByRole('searchbox', { name: 'Search account records' }),
  ).toBeVisible()
  await expect(
    page.getByRole('heading', { name: 'Account balances' }),
  ).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: 'Search workspace', exact: true }),
  ).toBeVisible()
})
