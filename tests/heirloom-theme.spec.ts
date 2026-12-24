import { expect, test, type Page } from '@playwright/test'

/**
 * Heirloom as a whole-store theme (GoCommerce D616) against a real engine: a preview over the active
 * theme on every page, kept through navigation and reload, invisible to another visitor, ended by an
 * invalid key and by Exit; then activated, and switched back. Needs a storefront and its engine:
 *
 *   THEME_FLOW_STORE=http://127.0.0.1:4302 THEME_FLOW_ENGINE=http://127.0.0.1:8093 THEME_FLOW_TOKEN=dev-token \
 *     bunx playwright test tests/heirloom-theme.spec.ts --project=chromium
 *
 * The store must have asked for and been granted Garden Bazaar and Heirloom. Skipped otherwise.
 */
const STORE = process.env.THEME_FLOW_STORE ?? ''
const ENGINE = process.env.THEME_FLOW_ENGINE ?? ''
const TOKEN = process.env.THEME_FLOW_TOKEN ?? ''

test.skip(!STORE || !ENGINE || !TOKEN, 'THEME_FLOW_STORE, THEME_FLOW_ENGINE and THEME_FLOW_TOKEN are not set')

const admin = (path: string, method: string, body?: unknown) =>
	fetch(ENGINE + path, {
		method,
		headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
		body: body === undefined ? undefined : JSON.stringify(body)
	})

async function useTheme(theme: string) {
	const res = await admin('/api/admin/x/layouts/store-theme', 'PUT', { theme })
	expect(res.status, `activate ${theme}`).toBe(200)
}

async function previewKey(theme: string) {
	const res = await admin(`/api/admin/x/layouts/premium-themes/${theme}/preview`, 'POST', {})
	expect(res.status).toBe(201)
	return ((await res.json()) as { data: { token: string } }).data.token
}

async function shell(page: Page) {
	const el = page.locator('div[data-theme-source]').first()
	return { theme: await el.getAttribute('data-theme'), layout: await el.getAttribute('data-layout') }
}

// The storefront and the engine keep the live theme for up to 30 seconds; a preview is never cached.
const settle = () => new Promise((r) => setTimeout(r, 32_000))

test.describe.configure({ mode: 'serial', timeout: 240_000 })

// The tests below change the store's live theme and a failure (or the serial run skipping the rest)
// can stop before the last one switches it back, leaving every later spec on this store, members-flow
// among them, on a theme without its cart icon. So the theme the store wore is read first and put
// back in afterAll, which runs however the tests ended.
let original = 'default'

test.beforeAll(async () => {
	try {
		const html = await (await fetch(STORE + '/')).text()
		const shellTag = html.match(/<div[^>]*data-theme-source[^>]*>/)?.[0] ?? ''
		const layout = shellTag.match(/data-layout="([^"]+)"/)?.[1]
		const theme = shellTag.match(/data-theme="([^"]+)"/)?.[1]
		original = layout ?? (theme === 'garden-bazaar' ? 'garden-bazaar' : 'default')
	} catch {
		original = 'default'
	}
})

test.afterAll(async () => {
	await admin('/api/admin/x/layouts/store-theme', 'PUT', { theme: original }).catch(() => undefined)
})

test('a Heirloom preview wins over Garden Bazaar on every page, for the previewer alone', async ({ browser }) => {
	await useTheme('garden-bazaar')
	await settle()
	const key = await previewKey('heirloom')
	const previewer = await browser.newContext()
	const page = await previewer.newPage()
	// A deep link carries the key once; every page of the visit keeps it.
	await page.goto(`${STORE}/products?theme_preview=${key}`)
	await expect(page).toHaveURL(/\/products$/)
	for (const path of ['/products', '/', '/checkout/cart', '/contact-us', '/no-such-page-xyz']) {
		await page.goto(STORE + path)
		expect(await shell(page), path).toEqual({ theme: 'default', layout: 'heirloom' })
	}
	await page.goto(STORE + '/products')
	await page.locator('main a[href*="/products/"]').first().click()
	await page.waitForURL(/\/products\/.+/)
	expect(await shell(page)).toEqual({ theme: 'default', layout: 'heirloom' })
	await page.reload()
	expect(await shell(page)).toEqual({ theme: 'default', layout: 'heirloom' })
	await page.goto(STORE + '/no-such-page-xyz')
	await expect(page.getByRole('heading', { name: 'This page is not in the collection' })).toBeVisible()

	// Another visitor at the same time sees the live store.
	const shopper = await browser.newContext()
	const other = await shopper.newPage()
	await other.goto(STORE + '/products')
	expect(await shell(other)).toEqual({ theme: 'garden-bazaar', layout: null })

	// Exit ends it at once.
	await page.goto(STORE + '/?theme_preview=off')
	expect(await shell(page)).toEqual({ theme: 'garden-bazaar', layout: null })
	await previewer.close()
	await shopper.close()
})

test('a key the engine refuses shows the live store', async ({ page }) => {
	await page.goto(`${STORE}/?theme_preview=${'A'.repeat(32)}`)
	expect(await shell(page)).toEqual({ theme: 'garden-bazaar', layout: null })
	await page.goto(STORE + '/products')
	expect(await shell(page)).toEqual({ theme: 'garden-bazaar', layout: null })
})

test('Heirloom is activated for every visitor, and switched back', async ({ page }) => {
	await useTheme('heirloom')
	await settle()
	for (const path of ['/', '/products', '/checkout/cart']) {
		await page.goto(STORE + path)
		expect(await shell(page), path).toEqual({ theme: 'default', layout: 'heirloom' })
	}
	await useTheme('garden-bazaar')
	await settle()
	await page.goto(STORE + '/')
	expect(await shell(page)).toEqual({ theme: 'garden-bazaar', layout: null })
})
