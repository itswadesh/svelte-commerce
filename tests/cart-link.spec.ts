import { test, expect, type Page } from '@playwright/test'
import { execSync } from 'node:child_process'

// The link in an abandoned-cart reminder (GoCommerce ext/cart-recovery) opens /cart/[token]. The token is the
// basket's own, and the engine is the only judge of it: a live one restores the bag, a forged one or one whose
// basket was cleared away gets a friendly page that shows nothing of anybody's basket and nothing of the
// engine's error. Run against a real engine, as the members-flow spec is, so it only runs on loopback:
//
//   PUBLIC_GOCOMMERCE_API_URL=http://127.0.0.1:8129/ PUBLIC_GOCOMMERCE_PROXY_PATH=/backend bun run build
//   PORT=4349 ORIGIN=http://127.0.0.1:4349 node build &
//   CART_LINK_PSQL='docker exec <postgres container> psql -U gocommerce -d gocommerce_test -c' \
//     bunx playwright test tests/cart-link.spec.ts --project=chromium
//
// CART_LINK_PSQL runs one SQL statement on the engine's database. It is only used to clear a basket away, as the
// engine's own clean-up of an old one does; without it the cleared-basket test is skipped.
const STORE = process.env.CART_LINK_STORE ?? 'http://127.0.0.1:4349'
const ENGINE = process.env.CART_LINK_ENGINE ?? 'http://127.0.0.1:8129'
const TOKEN = process.env.CART_LINK_TOKEN ?? 'dev-token'
const PSQL = process.env.CART_LINK_PSQL
const MUG = 'Cart link mug'
const CANARY = 'Somebody elses canary'
const loopback = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/

test.skip(!loopback.test(ENGINE), 'it adds products and baskets: only a local engine')

async function engine(method: string, path: string, body?: unknown) {
	const res = await fetch(ENGINE + path, {
		method,
		headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
		body: body === undefined ? undefined : JSON.stringify(body)
	})
	if (!res.ok && res.status !== 409) throw new Error(`${method} ${path}: ${res.status} ${await res.text()}`)
	return res
}

async function product(slug: string, title: string, sku: string) {
	await engine('POST', '/api/admin/products', { slug, title, status: 'active', description: title, sku, price_minor: 1600, stock: 500 })
	return (await (await fetch(`${ENGINE}/api/products/slug/${slug}`)).json()).data.variants[0].id as number
}

async function basket(variant: number) {
	const cart = (await (await engine('POST', '/api/carts', {})).json()).data.id as string
	await engine('POST', `/api/carts/${cart}/line-items`, { variant_id: variant, quantity: 1 })
	return cart
}

// What a shopper could be shown that they must not be: another basket, or the engine's own words.
async function expectNothingLeaks(page: Page, others: string[]) {
	const text = await page.locator('body').innerText()
	const html = await page.content()
	for (const word of [CANARY, ...others]) expect(text + html, `the page shows ${word}`).not.toContain(word)
	for (const word of ['cart_not_found', 'cart not found', 'Internal Server Error', '127.0.0.1:8129', 'stack', 'at async']) {
		expect(text, `the page shows "${word}"`).not.toContain(word)
	}
}

let mug = 0
let live = ''
let canary = ''

test.beforeAll(async () => {
	mug = await product('cart-link-mug', MUG, 'CART-LINK-MUG')
	const other = await product('cart-link-canary', CANARY, 'CART-LINK-CANARY')
	live = await basket(mug)
	canary = await basket(other)
})

test.use({ viewport: { width: 390, height: 844 } })

test('a valid link restores the bag', async ({ page }) => {
	await page.goto(`${STORE}/cart/${live}`)
	await page.waitForURL(/\/checkout\/cart$/, { timeout: 20_000 })
	await expect(page.locator('main').getByText(MUG).first()).toBeVisible({ timeout: 15_000 })
	await expect(page.locator('main')).not.toContainText(CANARY)
	expect(await page.evaluate(() => localStorage.getItem('cart_id'))).toBe(live)
	// Reload: the bag is this browser's now, the link is not needed again.
	await page.reload()
	await expect(page.locator('main').getByText(MUG).first()).toBeVisible({ timeout: 15_000 })
})

test('a forged link shows a friendly page and nobody\'s basket', async ({ page }) => {
	// Another shopper's basket is in the same store; a guess must not land on it.
	const forged = live.slice(0, -1) + (live.endsWith('a') ? 'b' : 'a')
	const errors: string[] = []
	page.on('pageerror', (e) => errors.push(e.message))
	// The engine is asked and says no, so the friendly page is its answer and not a page that never loaded.
	const refused = page.waitForResponse((r) => r.url().includes(`/api/carts/${forged}`) && r.status() === 404)
	await page.goto(`${STORE}/cart/${forged}`)
	await page.waitForURL(/\/checkout\/cart$/, { timeout: 20_000 })
	await refused
	await expect(page.getByRole('heading', { name: /couldn't load your bag|bag is empty|cart is empty/i })).toBeVisible({ timeout: 15_000 })
	await expect(page.locator('main').getByText(MUG)).toHaveCount(0)
	await expectNothingLeaks(page, [MUG])
	expect(errors, 'page errors').toEqual([])
})

test('a link whose basket was cleared away is just as friendly', async ({ page }) => {
	test.skip(!PSQL, 'CART_LINK_PSQL is not set')
	const gone = await basket(mug)
	execSync(`${PSQL} "DELETE FROM carts WHERE token = '${gone}'"`, { stdio: 'pipe' })
	expect((await fetch(`${ENGINE}/api/carts/${gone}`)).status).toBe(404)

	const refused = page.waitForResponse((r) => r.url().includes(`/api/carts/${gone}`) && r.status() === 404)
	await page.goto(`${STORE}/cart/${gone}`)
	await page.waitForURL(/\/checkout\/cart$/, { timeout: 20_000 })
	await refused
	await expect(page.getByRole('heading', { name: /couldn't load your bag|bag is empty|cart is empty/i })).toBeVisible({ timeout: 15_000 })
	await expect(page.locator('main').getByText(MUG)).toHaveCount(0)
	await expectNothingLeaks(page, [MUG])
})

test('a malformed link is refused on the page and never stored', async ({ page }) => {
	for (const bad of ['short', 'has%20space-in-it-and-long-enough', 'x'.repeat(200)]) {
		await page.goto(`${STORE}/cart/${bad}`)
		await expect(page.getByRole('heading', { name: 'This cart link is not valid' })).toBeVisible()
		await expect(page.getByRole('link', { name: 'Continue shopping' })).toBeVisible()
		expect(page.url()).not.toMatch(/\/checkout\/cart/)
		expect(await page.evaluate(() => localStorage.getItem('cart_id')), bad).toBeNull()
		await expectNothingLeaks(page, [MUG])
	}
})

test('the link page is not indexed', async ({ page }) => {
	await page.goto(`${STORE}/cart/short`)
	await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /noindex/)
})
