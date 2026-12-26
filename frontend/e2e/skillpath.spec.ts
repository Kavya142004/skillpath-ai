import { expect, test, type Page } from '@playwright/test'

// Needs the demo data: python -m app.cli seed
const password = process.env.DEMO_PASSWORD ?? ''

test('new student gets a plan and finishes the first stop', async ({ page }) => {
  await page.goto('/register')
  await page.getByLabel('Full name').fill('Test Student')
  await page.getByLabel('Email').fill(`student${Date.now()}@example.com`)
  await page.getByLabel('Password').fill('a-long-test-password')
  await page.getByRole('button', { name: 'Create account' }).click()

  await page.getByRole('link', { name: 'Add my skills' }).click()
  await page.getByLabel('Or paste text').fill('HTML, CSS, JavaScript and SQL')
  await page.getByRole('button', { name: 'Find skills' }).click()
  await page.getByRole('button', { name: 'Save skills' }).click()
  await expect(page.getByText('Skills saved')).toBeVisible()

  await page.getByRole('link', { name: 'Careers' }).click()
  await page.getByRole('link', { name: /Front-end developer/ }).click()
  await page.getByRole('button', { name: 'Make this my goal' }).click()
  const first = page.locator('main ol > li').first()
  await first.getByRole('button', { name: 'Start' }).click()
  await first.getByRole('button', { name: 'I learned it' }).click()
  await expect(first.getByText('Finished')).toBeVisible()
})

async function signIn(page: Page, email: string) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: /Hello/ })).toBeVisible()
}

test('a student cannot open admin pages', async ({ page }) => {
  await signIn(page, 'student@example.com')
  await page.goto('/app/catalog')
  await expect(page).toHaveURL(/\/app$/)
})

test('compare a job with a resume and export the plan', async ({ page }) => {
  await signIn(page, 'student@example.com')
  await page.getByRole('link', { name: 'Job check' }).first().click()
  await page.getByRole('button', { name: 'Compare with my resume' }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog
    .getByLabel('Or paste the text')
    .fill('Built a REST API in Java and Spring Boot\nWrote unit tests with JUnit\nTaught programming to 30 school children')
  await dialog.getByRole('button', { name: 'Compare' }).click()
  const tests = dialog.getByRole('listitem').filter({ hasText: 'You write tests for your code' })
  await expect(tests).toContainText('Your resume: Wrote unit tests with JUnit')
  await expect(dialog.getByText(/^Not in your resume: .*Kubernetes/)).toBeVisible()
  await page.keyboard.press('Escape')

  await page.goto('/app/plan')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Add to calendar' }).click()
  expect((await download).suggestedFilename()).toBe('learning-plan.ics')
})
