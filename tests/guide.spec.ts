import { expect, test } from '@playwright/test'

test('shop guide opens every tab and dashboard shortcuts open forms', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Shop guide', exact: true }).click()
  await expect(
    page.getByRole('heading', { name: 'Shop guide', exact: true }),
  ).toBeVisible()
  const links = await page.locator('.guide-list a').all()
  expect(links).toHaveLength(18)
  const routes = await Promise.all(
    links.map((link) => link.getAttribute('href')),
  )
  for (const route of routes) {
    await page
      .locator('.guide-list a')
      .filter({ visible: true })
      .and(page.locator(`a[href="${route}"]`))
      .click()
    await expect(page).toHaveURL((url) => url.pathname === route)
    await expect(page.locator('main h1')).toBeVisible()
    await page.getByRole('link', { name: 'Shop guide', exact: true }).click()
  }
  await page
    .locator('.guide-list')
    .getByRole('link', { name: 'Dashboard', exact: true })
    .click()
  await page.getByRole('link', { name: 'Receive payment', exact: true }).click()
  await expect(
    page
      .getByRole('dialog', { name: /Record payment/ })
      .or(
        page
          .getByRole('dialog')
          .getByRole('heading', { name: 'Record payment' }),
      ),
  ).toBeVisible()
  await page.goBack()
  await page.getByRole('link', { name: 'Add expense', exact: true }).click()
  await expect(
    page.getByRole('dialog').getByRole('heading', { name: 'Add expense' }),
  ).toBeVisible()
})
