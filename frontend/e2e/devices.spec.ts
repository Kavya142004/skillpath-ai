import { expect, test } from '@playwright/test'

// Every page of the menu must fit on every kind of device. Needs the demo data.
const devices = [
  ['small phone', 360, 740],
  ['phone', 412, 915],
  ['tablet', 820, 1180],
  ['laptop', 1366, 768],
  ['large screen', 1920, 1080],
] as const

test('all pages fit on phones, tablets, laptops and large screens', async ({ page }) => {
  test.setTimeout(90_000)
  await page.goto('/login')
  await page.getByLabel('Email').fill('student@example.com')
  await page.getByLabel('Password').fill(process.env.DEMO_PASSWORD ?? '')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.waitForURL('**/app')
  const links = page.locator('nav[aria-label="Main"] a')
  await expect(links.first()).toBeAttached()
  const paths = await links.evaluateAll((all) => all.map((link) => link.getAttribute('href')))
  expect(paths.length).toBeGreaterThan(3)
  const problems: string[] = []
  for (const path of ['/', ...paths]) {
    await page.goto(path!)
    await page.locator('h1').first().waitFor()
    await page.waitForTimeout(500)
    for (const [device, width, height] of devices) {
      await page.setViewportSize({ width, height })
      await page.waitForTimeout(100)
      const tooWide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
      if (tooWide > 0) problems.push(`${path} is ${tooWide}px too wide on a ${device}`)
    }
  }
  expect(problems).toEqual([])
})

test('the menu is reachable on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/login')
  await page.getByLabel('Email').fill('student@example.com')
  await page.getByLabel('Password').fill(process.env.DEMO_PASSWORD ?? '')
  await page.getByRole('button', { name: 'Sign in' }).click()
  const bar = page.getByRole('navigation', { name: 'Quick links' })
  await bar.getByRole('link').nth(1).click()
  await expect(bar.getByRole('link').nth(1)).toHaveAttribute('aria-current', 'page')
  await bar.getByRole('button', { name: 'More' }).click()
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Settings' })
    .click()
  await expect(page.getByText('Phone, tablet and other devices')).toBeVisible()
})

test('the app can be installed and opens without a connection', async ({ page, context }) => {
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready)
  const problems = await (await context.newCDPSession(page)).send('Page.getInstallabilityErrors')
  expect(problems.installabilityErrors.filter((e) => e.errorId !== 'in-incognito')).toEqual([])
  await page.reload() // now the files go through the service worker
  await page.waitForLoadState('networkidle')
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('h1').first()).toBeVisible()
})
