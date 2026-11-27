import { expect, test } from '@playwright/test'

for (const path of ['/khata', '/customers']) {
  test(
    'product and customer records open as pages and can be searched on ' + path,
    async ({ page }) => {
      await page.goto('/products')
      await page
        .getByPlaceholder('Search by name, SR or brand…')
        .fill('Maple Leaf')
      await page.getByRole('button', { name: /Maple Leaf White/ }).click()
      const product = page.getByRole('region', {
        name: 'Maple Leaf White (Demo)',
      })
      await expect(product.getByRole('heading', { level: 1 })).toBeVisible()
      await expect(page).toHaveURL(/products\?product=/)
      await expect(
        page.getByRole('heading', { name: 'Product catalog', exact: true }),
      ).toHaveCount(0)
      await product
        .getByRole('searchbox', { name: 'Search product records' })
        .fill('opening')
      await expect(
        product.getByRole('cell', { name: 'opening', exact: true }),
      ).toBeVisible()
      await product
        .getByRole('button', { name: 'Edit product', exact: true })
        .click()
      const editor = page.getByRole('dialog', {
        name: 'Edit product',
        exact: true,
      })
      await expect(editor).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(editor).toHaveCount(0)
      await expect(product.getByRole('heading', { level: 1 })).toBeVisible()
      await product
        .getByRole('button', { name: 'Adjust stock', exact: true })
        .click()
      const adjustment = page.getByRole('dialog', {
        name: 'Stock adjustment',
        exact: true,
      })
      await adjustment
        .getByRole('button', { name: 'Close', exact: true })
        .click()
      await expect(
        product.getByRole('searchbox', { name: 'Search product records' }),
      ).toHaveValue('opening')
      await product.getByRole('button', { name: 'Back', exact: true }).click()
      await expect(
        page.getByPlaceholder('Search by name, SR or brand…'),
      ).toHaveValue('Maple Leaf')

      await page
        .getByRole('link', { name: 'Update rates', exact: true })
        .click()
      await page
        .getByRole('searchbox', { name: 'Search materials or SR' })
        .fill('D-104')
      await expect(
        page.getByRole('cell', { name: 'Maple Leaf White (Demo)' }),
      ).toBeVisible()
      await expect(
        page.getByRole('cell', { name: 'Lucky OPC (Demo)' }),
      ).toHaveCount(0)

      await page.goto(path)
      await page
        .getByRole('button', { name: 'Ahmed Builders (Demo)', exact: true })
        .first()
        .click()
      const account = page.getByRole('region', {
        name: 'Ahmed Builders (Demo)',
      })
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

      const products = account.locator('.khata-ledger-products').first()
      await expect(products).toContainText('Total Rs')
      const productName = (
        await products.locator('li').first().innerText()
      ).split(' (Demo)')[0]
      await account.getByRole('searchbox').fill(productName)
      const reference = products
        .locator('xpath=ancestor::tr')
        .getByRole('button')
      const code = await reference.innerText()
      await reference.click()
      await expect(reference).toHaveAttribute('aria-current', 'true')
      const ledgerSlip = page.getByRole('region', { name: 'Slip details' })
      await expect(ledgerSlip.getByRole('heading')).toContainText(code)
      await expect(page).toHaveURL(
        (url) => url.pathname === path && url.searchParams.has('slip'),
      )
      await ledgerSlip
        .getByRole('button', { name: 'Close', exact: true })
        .click()
      await expect(account.getByRole('searchbox')).toHaveValue(productName)
      await account.getByRole('searchbox').clear()

      await account
        .getByRole('button', { name: 'Invoices', exact: true })
        .click()
      await account.getByRole('row').nth(1).getByRole('button').click()
      const slip = page.getByRole('region', { name: 'Slip details' })
      await expect(
        slip.getByRole('button', { name: 'Print A4 / PDF' }),
      ).toBeVisible()
      await expect(account.getByRole('heading', { level: 1 })).toBeVisible()
      await expect(page).toHaveURL(
        (url) => url.pathname === path && url.searchParams.has('slip'),
      )
      await slip.getByRole('button', { name: 'Close', exact: true }).click()
      await expect(slip).toHaveCount(0)
      await expect(account.getByRole('row').nth(1)).toBeVisible()
    },
  )
}
