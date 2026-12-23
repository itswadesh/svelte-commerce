import { test, expect, type Page } from '@playwright/test'

// One Add to bag on screen at a time (owner, 2026-12-09, "the Bewakoof way"): the fixed bar on a
// phone, the page's own button from sm up, and the page's own button on a phone whenever the store
// has switched the bar off (pdp_sticky_buy).
//
// It changes the store it is pointed at (a product, and the published theme settings for the
// last test), so it only runs against a local or CI engine. Run it like the members flow:
//   MEMBERS_FLOW_STORE=http://127.0.0.1:4173 MEMBERS_FLOW_ENGINE=http://127.0.0.1:8090 bunx playwright test tests/pdp-single-cta.spec.ts
const STORE = process.env.MEMBERS_FLOW_STORE ?? 'http://127.0.0.1:4173'
const ENGINE = process.env.MEMBERS_FLOW_ENGINE ?? 'http://127.0.0.1:8090'
const TOKEN = process.env.MEMBERS_FLOW_TOKEN ?? 'dev-token'
const SLUG = 'single-cta-tee'
const SHOTS = process.env.PDP_SHOTS_DIR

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

// The theme settings ride with the home page's draft; publishing is how a store switches the bar.
async function setStickyBuy(on: boolean) {
	const got = (await (await admin('GET', '/api/admin/x/layouts/home')).json()).data
	const document = { ...got.document, theme_settings: { ...(got.document.theme_settings ?? {}), pdp_sticky_buy: on } }
	const saved = (await (await admin('PUT', '/api/admin/x/layouts/home', { version: got.version, document })).json()).data
	await admin('POST', '/api/admin/x/layouts/home/publish', { version: saved.version })
}

const addToBag = (page: Page) =>
	page.locator('[data-testid="add-to-cart-button"], [data-testid="sticky-add-to-cart-button"]').filter({ visible: true })

// The wishlist heart is on screen once, at every width: by the title on a phone, in the buy row from sm up.
const hearts = (page: Page) => page.getByRole('button', { name: 'Add to wishlist' }).filter({ visible: true })

async function open(page: Page) {
	const errors: string[] = []
	page.on('pageerror', (e) => errors.push(e.message))
	page.on('console', (m) => {
		if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(m.text())
	})
	await page.goto(`${STORE}/products/${SLUG}`)
	await expect(page.getByRole('heading', { name: 'Single CTA tee' }).first()).toBeVisible()
	return errors
}

test.describe('one Add to bag at a time', () => {
	test.skip(!local, 'changes the store it runs against: only a local or CI engine')
	test.describe.configure({ mode: 'serial', timeout: 90_000 })

	test.beforeAll(async () => {
		if ((await fetch(`${ENGINE}/api/products/slug/${SLUG}`)).status === 404)
			await admin('POST', '/api/admin/products', {
				slug: SLUG,
				title: 'Single CTA tee',
				status: 'active',
				description: 'One button to buy it.',
				options: [{ name: 'Size', values: ['S', 'M'] }],
				variants: [
					{ sku: 'SINGLE-CTA-S', price_minor: 1000, options: ['S'], stock_on_hand: 5 },
					{ sku: 'SINGLE-CTA-M', price_minor: 1200, options: ['M'], stock_on_hand: 5 }
				]
			})
		// The members flow leaves members-only prices on, and a guest has no Add to bag then.
		await fetch(`${ENGINE}/api/admin/plugins/sign-in-to-shop`, {
			method: 'PATCH',
			headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
			body: JSON.stringify({ enabled: false })
		})
		await setStickyBuy(true)
		// The storefront keeps the store and its settings for up to a minute.
		for (let i = 0; i < 40; i++) {
			const html = await (await fetch(`${STORE}/products/${SLUG}`)).text()
			if (html.includes('Add to bag') && !html.includes('Sign in to see prices')) return
			await new Promise((r) => setTimeout(r, 3000))
		}
	})

	test.afterAll(async () => {
		if (local) await setStickyBuy(true)
	})

	test('phone: only the bottom bar, at the top and scrolled', async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 844 })
		const errors = await open(page)
		await expect(page.getByTestId('sticky-add-to-cart-button')).toBeVisible()
		await expect(addToBag(page)).toHaveCount(1)
		await expect(page.getByTestId('add-to-cart-button')).toHaveCount(0)
		await expect(hearts(page)).toHaveCount(1)
		if (SHOTS) await page.screenshot({ path: `${SHOTS}/fixed-390-top.png` })
		for (const fraction of [0.4, 1]) {
			await page.evaluate((f) => window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * f), fraction)
			await expect(addToBag(page)).toHaveCount(1)
			await expect(page.getByTestId('sticky-add-to-cart-button')).toBeInViewport()
		}
		if (SHOTS) await page.screenshot({ path: `${SHOTS}/fixed-390-bottom.png` })
		expect(errors).toEqual([])
	})

	test('phone: the bar still asks for a size first', async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 844 })
		await open(page)
		await page.getByTestId('sticky-add-to-cart-button').click()
		await expect(page.getByTestId('size-sheet')).toBeVisible()
	})

	test('desktop: only the inline button', async ({ page }) => {
		await page.setViewportSize({ width: 1440, height: 900 })
		const errors = await open(page)
		await expect(page.getByTestId('add-to-cart-button')).toBeVisible()
		await expect(addToBag(page)).toHaveCount(1)
		await expect(page.getByTestId('sticky-add-to-cart-button')).toHaveCount(0)
		await expect(hearts(page)).toHaveCount(1)
		if (SHOTS) await page.screenshot({ path: `${SHOTS}/fixed-1440.png` })
		expect(errors).toEqual([])
	})

	test('phone with the bar switched off: the inline button shows', async ({ page }) => {
		await setStickyBuy(false)
		await page.setViewportSize({ width: 390, height: 844 })
		// The storefront keeps the published settings for thirty seconds.
		await expect(async () => {
			await page.goto(`${STORE}/products/${SLUG}`)
			await expect(page.getByTestId('add-to-cart-button')).toBeVisible({ timeout: 3000 })
		}).toPass({ timeout: 60_000, intervals: [3000] })
		await expect(addToBag(page)).toHaveCount(1)
		await expect(page.getByTestId('sticky-add-to-cart-button')).toHaveCount(0)
		await expect(hearts(page)).toHaveCount(1)
		if (SHOTS) await page.screenshot({ path: `${SHOTS}/fixed-390-bar-off.png` })
	})

	test('desktop with the bar switched off: still one heart', async ({ page }) => {
		await page.setViewportSize({ width: 1440, height: 900 })
		await expect(async () => {
			await page.goto(`${STORE}/products/${SLUG}`)
			await expect(page.getByTestId('add-to-cart-button')).toBeVisible({ timeout: 3000 })
		}).toPass({ timeout: 60_000, intervals: [3000] })
		await expect(hearts(page)).toHaveCount(1)
	})
})
