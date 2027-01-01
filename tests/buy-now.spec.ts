import { test, expect, type Page } from '@playwright/test'

// Buy now (GoCommerce ext/layouts: the product page's Product section, `buy_now`). Off, the page has
// Add to bag alone. On, Buy now adds the same line and goes straight to checkout's address step, past
// the bag drawer, with the rest of the bag still in it; with no size picked it asks for one first.
//
// It changes the store it is pointed at (two products, the published product page template and the
// published theme settings), so it only runs against a local or CI engine, and in the config's
// one-at-a-time project with pdp-single-cta.spec.ts, which switches the same bar. Run it like the
// members flow:
//   MEMBERS_FLOW_STORE=http://127.0.0.1:4173 MEMBERS_FLOW_ENGINE=http://127.0.0.1:8090 bunx playwright test tests/buy-now.spec.ts
const STORE = process.env.MEMBERS_FLOW_STORE ?? 'http://127.0.0.1:4173'
const ENGINE = process.env.MEMBERS_FLOW_ENGINE ?? 'http://127.0.0.1:8090'
const TOKEN = process.env.MEMBERS_FLOW_TOKEN ?? 'dev-token'
const TEE = 'buy-now-tee'
const MUG = 'buy-now-mug'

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

const data = async (res: Response) => (await res.json()).data

/** Publishes the product page with its Product section's Buy now switch on or off. */
async function setBuyNow(on: boolean) {
	const got = await data(await admin('GET', '/api/admin/x/layouts/product'))
	const sections = got.document.sections.map((s: { type: string; settings?: Record<string, unknown> }) =>
		s.type === 'main-product' ? { ...s, settings: { ...(s.settings ?? {}), buy_now: on } } : s
	)
	const saved = await data(await admin('PUT', '/api/admin/x/layouts/product', { version: got.version, document: { ...got.document, sections } }))
	await admin('POST', '/api/admin/x/layouts/product/publish', { version: saved.version })
}

// The theme settings ride with the home page's draft; publishing is how a store switches the phone's bar.
async function setStickyBuy(on: boolean) {
	const got = await data(await admin('GET', '/api/admin/x/layouts/home'))
	const document = { ...got.document, theme_settings: { ...(got.document.theme_settings ?? {}), pdp_sticky_buy: on } }
	const saved = await data(await admin('PUT', '/api/admin/x/layouts/home', { version: got.version, document }))
	await admin('POST', '/api/admin/x/layouts/home/publish', { version: saved.version })
}

// The storefront keeps a published template and the theme settings for a while, and a page a
// browser asks for (text/html, html-cache.ts) for up to half a minute more: a first visit's copy
// apart from the copy for a visit carrying the store cookie that first one set. So each wait reads
// the page's data as both would get it. The server's own drawing is no guide: whether it drew the
// button depends on the phone's bar too.
async function waitForPage(read: (html: string) => string | undefined, want: string) {
	const url = `${STORE}/products/${TEE}`
	// A page the cache does not answer (not text/html) sets the store cookie afresh.
	const store = /litekart_store_id=[^;]*/.exec((await fetch(url)).headers.get('set-cookie') ?? '')?.[0]
	const visits: Record<string, string>[] = [{ accept: 'text/html' }, ...(store ? [{ accept: 'text/html', cookie: store }] : [])]
	const seen = async () => {
		const values = await Promise.all(visits.map(async (headers) => read(await (await fetch(url, { headers })).text())))
		return values.every((value) => value === values[0]) ? values[0] : `mixed: ${values.join(', ')}`
	}
	await expect.poll(seen, { timeout: 90_000, intervals: [3000] }).toBe(want)
}

// A store that never saved its product page has no switch at all, which reads as off.
const waitForBuyNow = (present: boolean) => waitForPage((html) => /buy_now:(true|false)/.exec(html)?.[1] ?? 'false', String(present))

// pdp-single-cta.spec.ts switches the bar off and back on; its last word may still be cached.
const waitForStickyBar = () => waitForPage((html) => /pdp_sticky_buy:(true|false)/.exec(html)?.[1], 'true')

const buyNow = (page: Page) => page.locator('[data-testid="buy-now-button"], [data-testid="sticky-buy-now-button"]').filter({ visible: true })
const addToBag = (page: Page) =>
	page.locator('[data-testid="add-to-cart-button"], [data-testid="sticky-add-to-cart-button"]').filter({ visible: true })

async function open(page: Page, slug: string) {
	const errors: string[] = []
	page.on('pageerror', (e) => errors.push(e.message))
	page.on('console', (m) => {
		if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(m.text())
	})
	await page.goto(`${STORE}/products/${slug}`)
	await page.waitForLoadState('networkidle')
	return errors
}

test.describe('Buy now', () => {
	test.skip(!local, 'changes the store it runs against: only a local or CI engine')
	test.describe.configure({ mode: 'serial', timeout: 120_000 })

	test.beforeAll(async () => {
		test.setTimeout(240_000)
		if ((await fetch(`${ENGINE}/api/products/slug/${TEE}`)).status === 404)
			await admin('POST', '/api/admin/products', {
				slug: TEE,
				title: 'Buy now tee',
				status: 'active',
				description: 'Bought in one tap.',
				options: [{ name: 'Size', values: ['S', 'M'] }],
				variants: [
					{ sku: 'BUY-NOW-S', price_minor: 1000, options: ['S'], stock_on_hand: 50 },
					{ sku: 'BUY-NOW-M', price_minor: 1200, options: ['M'], stock_on_hand: 50 }
				]
			})
		if ((await fetch(`${ENGINE}/api/products/slug/${MUG}`)).status === 404)
			await admin('POST', '/api/admin/products', {
				slug: MUG,
				title: 'Buy now mug',
				status: 'active',
				description: 'Already in the bag.',
				variants: [{ sku: 'BUY-NOW-MUG', price_minor: 800, track_inventory: false }]
			})
		// The members flow leaves members-only prices on, and a guest has no Add to bag then.
		await admin('PATCH', '/api/admin/plugins/sign-in-to-shop', { enabled: false })
		await setStickyBuy(true)
		await setBuyNow(false)
		await waitForStickyBar()
		await waitForBuyNow(false)
	})

	test.afterAll(async () => {
		if (local) await setBuyNow(false)
	})

	test('off: Add to bag alone, on a phone and a computer', async ({ page }) => {
		for (const width of [390, 1440]) {
			await page.setViewportSize({ width, height: width < 640 ? 844 : 900 })
			const errors = await open(page, TEE)
			await expect(addToBag(page)).toHaveCount(1)
			await expect(buyNow(page)).toHaveCount(0)
			expect(errors).toEqual([])
		}
	})

	test('on: beside Add to bag in the phone bar, under it on a computer, nothing cut off at 360', async ({ page }) => {
		await setBuyNow(true)
		await waitForBuyNow(true)
		for (const width of [360, 390, 1440]) {
			await page.setViewportSize({ width, height: width < 640 ? 780 : 900 })
			const errors = await open(page, TEE)
			const button = buyNow(page)
			await expect(button).toHaveCount(1)
			await expect(button).toHaveAccessibleName(/Buy now/)
			await expect(button).toHaveAttribute('data-testid', width < 640 ? 'sticky-buy-now-button' : 'buy-now-button')
			const [buy, add] = [await button.boundingBox(), await addToBag(page).boundingBox()]
			if (width < 640) expect(buy!.x).toBeGreaterThanOrEqual(add!.x + add!.width)
			else expect(buy!.y).toBeGreaterThanOrEqual(add!.y + add!.height - 0.5)
			expect(buy!.x + buy!.width).toBeLessThanOrEqual(width)
			expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
			expect(errors).toEqual([])
		}
	})

	test('phone: asks for a size, then checkout with the rest of the bag, and no bag drawer', async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 844 })
		await open(page, MUG)
		await addToBag(page).click()
		await expect(page.getByTestId('cart-icon')).toContainText('1')
		await page.keyboard.press('Escape')

		const errors = await open(page, TEE)
		await page.getByTestId('sticky-buy-now-button').click()
		const sheet = page.getByTestId('size-sheet')
		await expect(sheet).toBeVisible()
		await sheet.getByRole('button', { name: 'M', exact: true }).click()
		await page.waitForURL(/\/checkout\/address/)
		await expect(page.getByRole('dialog').filter({ hasText: /your bag/i })).toHaveCount(0)

		// A checkout is for the whole bag: the bag page lists what the address step is checking out.
		await page.goto(`${STORE}/checkout/cart`)
		await expect(page.getByText('Buy now tee').first()).toBeVisible()
		await expect(page.getByText('Buy now mug').first()).toBeVisible()
		expect(errors).toEqual([])
	})

	test('computer: a picked size goes straight to checkout, from the keyboard', async ({ page }) => {
		await page.setViewportSize({ width: 1440, height: 900 })
		const errors = await open(page, TEE)
		await page.getByRole('group', { name: 'Size' }).getByRole('button', { name: 'S', exact: true }).click()
		await page.getByTestId('buy-now-button').focus()
		await page.keyboard.press('Enter')
		await page.waitForURL(/\/checkout\/address/)
		await page.goto(`${STORE}/checkout/cart`)
		await expect(page.getByText('Buy now tee').first()).toBeVisible()
		expect(errors).toEqual([])
	})
})
