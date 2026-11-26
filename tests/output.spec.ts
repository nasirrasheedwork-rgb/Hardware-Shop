import { expect, test } from '@playwright/test'
import * as XLSX from 'xlsx'
test('offline XLSX export and invoice print layouts use stored data', async ({
  page,
  context,
}) => {
  await page.addInitScript(() => {
    window.print = () => {
      document.documentElement.dataset.printed = 'yes'
    }
  })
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
  await context.setOffline(true)
  const downloadEvent = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  const download = await downloadEvent
  expect(download.suggestedFilename()).toMatch(/^Dashboard.+\.xlsx$/)
  const stream = await download.createReadStream()
  const chunks = []
  for await (const chunk of stream!) chunks.push(chunk)
  const book = XLSX.read(Buffer.concat(chunks))
  expect(XLSX.utils.sheet_to_json(book.Sheets.Report)).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ Metric: 'Total sales' }),
    ]),
  )
  await page.getByRole('link', { name: 'Sales slips', exact: true }).click()
  await page
    .locator('table tbody tr')
    .first()
    .getByRole('button')
    .first()
    .click()
  await page.getByRole('button', { name: 'Print 80mm', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-printed', 'yes')
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('.print-document.thermal')).toBeVisible()
  await expect(page.locator('.print-document.thermal')).toContainText('Total')
  await page.emulateMedia({ media: 'screen' })
  await page
    .getByRole('button', { name: 'Print A4 / PDF', exact: true })
    .click()
  await expect(page.locator('.print-document.thermal')).toHaveCount(0)
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('.print-document .signature')).toBeVisible()
  const pdf = await page.pdf({ format: 'A4' })
  expect(pdf.subarray(0, 4).toString()).toBe('%PDF')
})
