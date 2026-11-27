import { test, expect } from '@playwright/test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from '@playwright/test'
test('demo, product conversion, reversal, responsive layout and dark mode', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Sales trend' })).toBeVisible()
  await expect(
    page.getByRole('heading', { name: 'Recent sales' }),
  ).toBeVisible()
  await expect(page.getByText('Demo workspace')).toBeVisible()
  await page
    .getByRole('link', { name: 'Products', exact: false })
    .first()
    .click()
  await page
    .getByPlaceholder('Search by name, SR or brand…')
    .fill('White Chips')
  await page.getByRole('button', { name: /White Chips/ }).click()
  await page.getByRole('button', { name: 'Sell this' }).click()
  await page.getByLabel('Unit', { exact: true }).selectOption('Maund')
  await page.getByLabel('Quantity', { exact: true }).fill('0.5')
  await page.getByRole('button', { name: 'Save F8', exact: true }).click()
  await expect(
    page.locator('.workflow-page:visible, dialog:modal'),
  ).toContainText('0.5 Maund')
  await page.getByRole('button', { name: 'Return', exact: true }).click()
  await page.getByLabel(/White Chips/).fill('0.25')
  await page.getByLabel('Reason').fill('Customer returned half')
  await page.getByRole('button', { name: 'Save return' }).click()
  await expect(
    page.locator('.workflow-page:visible, dialog:modal'),
  ).toContainText('0.25 Maund')
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Close', exact: true })
    .click()
  await page.setViewportSize({ width: 375, height: 812 })
  await page.getByRole('button', { name: 'Toggle theme' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  const viewport = await page.evaluate(() => ({
    width: window.innerWidth,
    scroll: document.documentElement.scrollWidth,
  }))
  expect(viewport.scroll).toBeLessThanOrEqual(viewport.width)
  expect(errors).toEqual([])
})
test('production PWA opens and PIN unlocks offline after browser restart', async ({
  baseURL,
}) => {
  const profile = await mkdtemp(join(tmpdir(), 'hardware-erp-'))
  let context = await chromium.launchPersistentContext(profile, {
    channel: 'msedge',
    headless: true,
  })
  try {
    const page = context.pages()[0]
    await page.goto(baseURL!)
    await page.getByRole('heading', { name: 'Recent sales' }).waitFor()
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready
    })
    await expect
      .poll(() => page.evaluate(() => !!navigator.serviceWorker.controller))
      .toBe(true)
    await page.getByRole('button', { name: 'Switch workspace' }).click()
    await page.getByRole('button', { name: 'Open local shop' }).click()
    await expect(
      page.getByRole('heading', { name: 'Set up your shop' }),
    ).toBeVisible()
    await page.getByRole('link', { name: 'Settings', exact: true }).click()
    await page.getByRole('button', { name: 'Security', exact: true }).click()
    await page.getByLabel(/^Offline PIN/).fill('2836')
    await page.getByRole('button', { name: 'Save settings' }).click()
    await expect(page.getByText('PIN and auto-lock saved')).toBeVisible()
    await context.close()
    context = await chromium.launchPersistentContext(profile, {
      channel: 'msedge',
      headless: true,
      offline: true,
    })
    const offline = context.pages()[0]
    await offline.goto(baseURL!)
    await expect(
      offline.getByRole('heading', { name: 'Unlock Hardware ERP' }),
    ).toBeVisible()
    await offline.getByLabel('Offline PIN').fill('2836')
    await offline.getByRole('button', { name: 'Unlock', exact: true }).click()
    await expect(
      offline.getByRole('heading', { name: 'Set up your shop' }),
    ).toBeVisible()
    await expect(
      offline.getByRole('link', { name: 'Offline', exact: true }),
    ).toBeVisible()
  } finally {
    await context.close()
    await rm(profile, { recursive: true, force: true })
  }
})
