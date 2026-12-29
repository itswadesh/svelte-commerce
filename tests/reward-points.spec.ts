import { test, expect, type Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'

// Reward points (GoCommerce D454) against a real engine, on a phone: the balance, its value, expiry
// and history in the account, then "Use my reward points" at checkout with the engine's own figures
// in the price summary; and nothing anywhere once the store switches points off.
//
// It changes the store it is pointed at (switches, a product, a shopper, their points), so it only
// runs against a loopback engine. Points are kept against a confirmed email, and the engine mails
// the confirmation link and never shows it, so the shopper's address is confirmed straight in the
// throwaway database: POINTS_FLOW_PG_CONTAINER names the local Postgres container behind the engine.
const STORE = process.env.POINTS_FLOW_STORE ?? process.env.MEMBERS_FLOW_STORE ?? 'http://127.0.0.1:4173'
const ENGINE = process.env.POINTS_FLOW_ENGINE ?? process.env.MEMBERS_FLOW_ENGINE ?? 'http://127.0.0.1:8090'
const TOKEN = process.env.POINTS_FLOW_TOKEN ?? 'dev-token'
const PG = process.env.POINTS_FLOW_PG_CONTAINER ?? ''
const PG_DB = process.env.POINTS_FLOW_PG_DB ?? 'gocommerce_test'
const SHOTS = process.env.POINTS_FLOW_SHOTS ?? ''
const SLUG = 'points-flow-mug'
const PASSWORD = 'points-flow-pass1'
const EMAIL = `points-flow-${Date.now()}@example.com`

const local = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/.test(ENGINE)

async function admin(method: string, path: string, body?: unknown) {
	const res = await fetch(ENGINE + path, {
		method,
		headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
		body: body === undefined ? undefined : JSON.stringify(body)
	})
	if (!res.ok && res.status !== 409) throw new Error(`${method} ${path}: ${res.status} ${await res.text()}`)
	return res
}

const points = (enabled: boolean) =>
	admin('PATCH', '/api/admin/plugins/reward-points', {
		enabled,
		// 10 cents a point, at most half an order, at least 50 at once, lapsing after a year unused.
		settings: { earn_per_100: '5', point_value: '0.10', min_redeem: '50', max_share: '50', expiry_months: '12' }
	})

// The store record is cached for a minute; wait until the storefront has seen the switch.
async function untilStoreSays(page: Page, on: boolean) {
	for (let i = 0; i < 45; i++) {
		await page.goto(`${STORE}/my`)
		// The account menu's link, in the drawer on a phone, so it is counted whether shown or not.
		await page.locator('.acct-nav__link').first().waitFor({ state: 'attached' })
		if (((await page.locator('.acct-nav__link[href="/my/points"]').count()) > 0) === on) return
		await page.waitForTimeout(2000)
	}
	throw new Error(`the storefront never showed reward points ${on ? 'on' : 'off'}`)
}

async function signIn(page: Page) {
	// The sign-in dialog, which opens over any page; /sign-in is the members wall's and sends a
	// guest home while "sign in to shop" is off.
	await page.goto(`${STORE}/?show_auth=true&login=true`)
	const dialog = page.getByRole('dialog')
	const byEmail = dialog.getByRole('button', { name: 'Email' })
	await expect(dialog.locator('input[type=password]:visible').or(byEmail).first()).toBeVisible({ timeout: 15_000 })
	if (await byEmail.isVisible().catch(() => false)) await byEmail.click()
	await dialog.locator('input[type=email]:visible').fill(EMAIL)
	await dialog.locator('input[type=password]:visible').fill(PASSWORD)
	await dialog.getByRole('button', { name: 'Sign in', exact: true }).click()
	await expect(dialog).toHaveCount(0, { timeout: 20_000 })
}

const shot = async (page: Page, name: string) => {
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true })
}

test.describe('reward points, phone', () => {
	test.skip(!local, 'changes the store it runs against: only a local or CI engine')
	test.skip(!PG, 'needs POINTS_FLOW_PG_CONTAINER to confirm the shopper’s email in the throwaway database')
	test.use({ viewport: { width: 360, height: 780 }, hasTouch: true, isMobile: true })
	test.describe.configure({ mode: 'serial', timeout: 150_000 })

	test.beforeAll(async () => {
		await admin('PATCH', '/api/admin/plugins/identity', { enabled: true })
		await points(true)
		if ((await fetch(`${ENGINE}/api/products/slug/${SLUG}`)).status === 404)
			await admin('POST', '/api/admin/products', {
				slug: SLUG,
				title: 'Points flow mug',
				status: 'active',
				description: 'Bought with points.',
				sku: 'POINTS-FLOW-MUG',
				price_minor: 4000,
				stock: 500
			})
		const made = await fetch(`${ENGINE}/x/identity/register`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ email: EMAIL, password: PASSWORD, name: 'Points Flow' })
		})
		if (!made.ok) throw new Error(`register: ${made.status} ${await made.text()}`)
		execFileSync('docker', [
			'exec',
			PG,
			'psql',
			'-U',
			'gocommerce',
			'-d',
			PG_DB,
			'-v',
			'ON_ERROR_STOP=1',
			'-c',
			`UPDATE identity_customers SET email_verified_at = now() WHERE email = '${EMAIL}'`
		])
		await admin('POST', '/api/admin/reward-points/adjust', { email: EMAIL, points: 300, reason: 'Welcome gift' })
	})

	test.afterAll(async () => {
		await points(true)
	})

	test('the account shows the balance, its value, expiry and history', async ({ page }) => {
		const errors: string[] = []
		page.on('pageerror', (e) => errors.push(e.message))
		await signIn(page)
		await untilStoreSays(page, true)

		const card = page.getByTestId('reward-points')
		await expect(card).toBeVisible()
		await expect(page.getByTestId('points-balance')).toHaveText('300 points')
		await expect(page.getByTestId('points-value')).toHaveText(/Worth \$\s?30(\.00)?/)
		await expect(page.getByTestId('points-expiry')).toContainText('unless you earn or spend some before then')
		await expect(card.getByText('Welcome gift')).toBeVisible()
		await shot(page, 'points-dashboard-360')

		await page.getByTestId('points-link').click()
		await page.waitForURL(/\/my\/points$/)
		await expect(page.getByRole('heading', { name: 'Your points' })).toBeVisible()
		await expect(page.getByTestId('points-history')).toContainText('+300')
		const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
		expect(overflow, 'nothing wider than the phone').toBeLessThanOrEqual(0)
		await shot(page, 'points-page-360')
		for (const [w, h] of [
			[390, 844],
			[1440, 900]
		]) {
			await page.setViewportSize({ width: w, height: h })
			await shot(page, `points-page-${w}`)
		}
		expect(errors).toEqual([])
	})

	test('checkout spends them as the engine quotes, and refuses nothing it did not show', async ({ page }) => {
		const errors: string[] = []
		page.on('pageerror', (e) => errors.push(e.message))
		await signIn(page)
		await page.goto(`${STORE}/products/${SLUG}`)
		const added = page.waitForResponse((r) => r.request().method() === 'POST' && /\/line-items/.test(r.url()) && r.ok(), { timeout: 20_000 })
		await page.getByRole('button', { name: /add to bag/i }).first().click()
		await added
		await page.goto(`${STORE}/cart`)
		await page.getByRole('button', { name: /Proceed to shipping/ }).locator('visible=true').first().click()
		await page.waitForURL(/\/checkout\/address/, { timeout: 20_000 })
		// A new shopper, so no address is on file yet.
		await page.getByRole('button', { name: 'Add new address' }).click()
		const form = page.getByRole('dialog')
		await form.getByPlaceholder('First name').fill('Points')
		await form.getByPlaceholder('Last name').fill('Flow')
		await form.getByPlaceholder('+1234567890').fill('+12025550123')
		await form.getByPlaceholder('Street address').fill('1 Test Street')
		await form.getByPlaceholder('City').fill('Springfield')
		await form.getByPlaceholder('State').fill('IL')
		await form.getByRole('textbox', { name: /ZIP|PIN|Postal/i }).fill('62701')
		await form.getByRole('button', { name: 'Save address' }).click()
		await page.getByRole('dialog').getByRole('button', { name: 'Select' }).first().click()
		await page.getByRole('button', { name: /Continue to payment/ }).click()
		await page.waitForURL(/\/checkout\/payment/, { timeout: 20_000 })

		const use = page.getByTestId('use-points').locator('visible=true').first()
		await expect(use).toBeVisible()
		await expect(page.getByTestId('points-choice').locator('visible=true').first()).toContainText('300 points')
		await expect(page.getByTestId('points-row')).toHaveCount(0)
		await use.check()
		await expect(use).toBeChecked()

		// The engine's figures: half of the order at most, at 10 cents a point. The row and the
		// line under the tick say the same, and neither is worked out by the storefront.
		const row = page.getByTestId('points-row').locator('visible=true').first()
		await expect(row).toBeVisible({ timeout: 15_000 })
		const quoted = page.getByTestId('points-quoted').locator('visible=true').first()
		await expect(quoted).toBeVisible()
		const [, used, amount] = (await quoted.innerText()).match(/([\d,]+) points? take (\S+) off/) ?? []
		expect(Number(used.replace(/,/g, ''))).toBeGreaterThanOrEqual(50)
		expect(Number(used.replace(/,/g, ''))).toBeLessThanOrEqual(300)
		await expect(row).toContainText(`Reward points (${used})`)
		await expect(row).toContainText(`−${amount}`)
		await shot(page, 'points-checkout-360')

		await use.uncheck()
		await expect(page.getByTestId('points-row')).toHaveCount(0, { timeout: 15_000 })

		// Ticked, then the balance goes before the shopper comes back. The bag still asks for points
		// the engine will not give, and with nothing to spend no tick is drawn to undo it, so they
		// come off by themselves rather than leave every quote refused.
		await use.check()
		await expect(page.getByTestId('points-row').locator('visible=true').first()).toBeVisible({ timeout: 15_000 })
		await admin('POST', '/api/admin/reward-points/adjust', { email: EMAIL, points: -300, reason: 'Spent elsewhere' })
		const priced = page.waitForResponse(
			(r) => r.request().method() === 'POST' && /\/api\/checkout\/quote/.test(r.url()) && r.ok(),
			{ timeout: 20_000 }
		)
		await page.reload()
		await priced
		await expect(page.getByTestId('points-row')).toHaveCount(0, { timeout: 15_000 })
		await expect(page.getByText(/points must be spent at once/i)).toHaveCount(0, { timeout: 15_000 })
		await expect(page.getByTestId('use-points')).toHaveCount(0)
		expect(errors).toEqual([])
	})

	test('with points switched off, nothing shows', async ({ page }) => {
		await signIn(page)
		await points(false)
		await untilStoreSays(page, false)
		await expect(page.getByTestId('reward-points')).toHaveCount(0)
		await page.goto(`${STORE}/my/points`)
		await expect(page.getByTestId('points-empty')).toHaveText('This shop does not give reward points.')
	})
})
