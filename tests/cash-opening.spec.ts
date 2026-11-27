import { expect, test } from '@playwright/test'
test('opening cash overrides carry-forward and includes same-day cash', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-11-27T07:00:00Z'))
  await page.goto('/cash')
  await page.getByRole('button', { name: 'Set opening cash' }).click()
  const editor = page.getByRole('dialog', { name: 'Set opening cash' })
  await editor.getByLabel('Opening cash (Rs)').fill('5000')
  await editor.getByRole('button', { name: 'Save opening cash' }).click()
  await expect(page.getByText('Opening cash saved')).toBeVisible()
  const closing = page
    .getByRole('heading', { name: 'Day close', exact: true })
    .locator('xpath=..')
    .locator('xpath=..')
  await expect(closing.getByText('Rs 5,000', { exact: true })).toBeVisible()
  await expect(closing.getByText('Rs 5,559', { exact: true })).toBeVisible()
  await page.getByLabel('Business date').fill('2026-11-28')
  await expect(closing.getByText('Rs 5,559', { exact: true })).toHaveCount(2)
})
