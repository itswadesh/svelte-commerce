import { test, expect, type Page } from '@playwright/test'

// A live store whose Cashfree keys were rejected answered POST /api/checkout/cashfree with a 502
// payment_provider_refused, and the shopper read "The commerce engine answered 502". Here the bag,
// address and methods come from a local engine; only the attempt to pay is answered as that store's
// engine did, so nothing is placed and no gateway is called.
//
// It needs a local engine and this app served against it, as the members flow does:
// PAYMENT_REFUSED_ENGINE (default http://127.0.0.1:8090) and PAYMENT_REFUSED_STORE (default
// http://127.0.0.1:4173), with members-only prices off. Screenshots go to PAYMENT_REFUSED_SHOTS when set.

const STORE = process.env.PAYMENT_REFUSED_STORE ?? 'http://127.0.0.1:4173'
const ENGINE = process.env.PAYMENT_REFUSED_ENGINE ?? 'http://127.0.0.1:8090'
const TOKEN = process.env.PAYMENT_REFUSED_TOKEN ?? 'dev-token'
const SHOTS = process.env.PAYMENT_REFUSED_SHOTS
const SLUG = 'payment-refused-mug'
const REFUSED = "This payment method isn't available right now. Please choose another one, or try again later."
const local = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/.test(ENGINE)

async function admin(method: string, path: string, body?: unknown) {
	const res = await fetch(ENGINE + path, {
		method,
		headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
		body: body === undefined ? undefined : JSON.stringify(body)
	})
	if (!res.ok && res.status !== 409) throw new Error(`${method} ${path}: ${res.status} ${await res.text()}`)
}

async function reachPayment(page: Page) {
	await page.goto(`${STORE}/products/${SLUG}`)
	await page.waitForLoadState('networkidle')
	await page
		.getByRole('button', { name: /add to bag/i })
		.first()
		.click()
	await expect(page.getByTestId('cart-icon').locator('visible=true').first()).toHaveAttribute('aria-label', /Cart, 1 item/, { timeout: 15_000 })
	await page.goto(`${STORE}/cart`)
	await page
		.getByRole('button', { name: /Proceed to shipping/ })
		.locator('visible=true')
		.first()
		.click()
	await page.waitForURL(/\/checkout\/address/, { timeout: 20_000 })
	// A guest fills the delivery address in place.
	await page.getByPlaceholder('First name').fill('Refused')
	await page.getByPlaceholder('Last name').fill('Payment')
	await page.getByPlaceholder('your@email.com').fill(`payment-refused-${Date.now()}@example.com`)
	await page.getByPlaceholder('Mobile number').fill('2025550123')
	await page.getByPlaceholder('Street address').fill('1 Test Street')
	await page.getByPlaceholder('12345').fill('62701')
	await page.getByPlaceholder('City').fill('Springfield')
	await page.getByPlaceholder('State').fill('IL')
	await page
		.getByRole('button', { name: /Save & continue/ })
		.locator('visible=true')
		.first()
		.click()
	await page.waitForURL(/\/checkout\/payment/, { timeout: 20_000 })
	await expect(page.getByText('Select payment method')).toBeVisible()
}

test.describe('a payment method the provider refuses', () => {
	test.skip(!local, 'adds a product to the store it runs against: only a local or CI engine')
	test.describe.configure({ timeout: 120_000 })

	test.beforeAll(async () => {
		if ((await fetch(`${ENGINE}/api/products/slug/${SLUG}`)).status === 404)
			await admin('POST', '/api/admin/products', {
				slug: SLUG,
				title: 'Payment refused mug',
				status: 'active',
				description: 'For the refused-payment check.',
				sku: 'PAYMENT-REFUSED-MUG',
				price_minor: 1400,
				stock: 500
			})
	})

	for (const [name, viewport] of [
		['phone', { width: 375, height: 812 }],
		['desktop', { width: 1440, height: 900 }]
	] as const)
		test(`says so in plain words and keeps the shopper on checkout (${name})`, async ({ page }) => {
			await page.setViewportSize(viewport)
			const errors: string[] = []
			page.on('pageerror', (e) => errors.push(e.message))
			// The engine's answer on that store: the 5xx message is always masked (D86), 72 bytes.
			let attempts = 0
			// Only the attempt to pay (POST /api/checkout/<method>): the quote, rates and slots stay the engine's.
			await page.route(/\/api\/checkout\/(?!(quote|rates|countries|delivery-slots)\b)[a-z_]+(\?|$)/, (route) => {
				if (route.request().method() !== 'POST') return route.fallback()
				attempts++
				return route.fulfill({
					status: 502,
					contentType: 'application/json; charset=utf-8',
					body: '{"error":{"code":"payment_provider_refused","message":"internal error"}}'
				})
			})

			await reachPayment(page)
			await page.locator('label.checkout-option').first().click()
			await page
				.getByRole('button', { name: /Review order/ })
				.locator('visible=true')
				.first()
				.click()
			await page
				.getByRole('button', { name: /Confirm order|Place order/ })
				.locator('visible=true')
				.first()
				.click()

			const alert = page.getByRole('alert').filter({ hasText: REFUSED })
			await expect(alert).toBeVisible()
			expect(attempts).toBeGreaterThan(0)
			await expect(page).toHaveURL(/\/checkout\/payment/)
			// Back on the list, so another method can be picked; no engine or status words anywhere.
			await expect(page.getByText('Select payment method')).toBeVisible()
			await expect(page.locator('body')).not.toContainText('commerce engine')
			await expect(page.locator('body')).not.toContainText('internal error')
			await expect(page.locator('body')).not.toContainText('502')
			if (SHOTS) {
				await page.waitForTimeout(400)
				await page.screenshot({ path: `${SHOTS}/checkout-payment-refused-${viewport.width}.png`, fullPage: false })
			}
			expect(errors).toEqual([])
		})
})
