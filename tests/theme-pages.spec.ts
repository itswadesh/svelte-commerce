import { expect, test, type Browser, type Page } from '@playwright/test'

/**
 * Every theme the panel's Themes screen lists, walked as a whole store (T125): Default, the two store themes
 * (Aurum, Garden Bazaar) and the nine premium layouts. At 390 and 1440 px each one opens home, the
 * listing, a category, the category and collection indexes, a collection, a product, the phone menu, the
 * static pages (about, privacy, contact, FAQ), the missing page, and a whole guest checkout: address,
 * payment, review, the order confirmation, the order's status page, the lookup form and the failed-payment
 * page. A real order is placed (cash on delivery), so checkout is proven to still work in every theme.
 *
 * Each page's hook elements must be dressed by a rule in the theme's own styles.css (not only recoloured by
 * the preview's palette), with no console errors and no sideways scroll on any page.
 * `THEMES_SHOTS=<dir>` saves a screenshot of every page.
 *
 * Then the preview before purchase: with nothing bought, every listed theme gets a preview key, the key's
 * browser wears the theme, a shopper's browser and the live theme setting do not, and the premium themes
 * are still refused when used ("buy it" when the engine sells themes, docs/theme-compatibility.md).
 *
 *   THEMES_STORE=http://127.0.0.1:4325 THEMES_ENGINE=http://127.0.0.1:8099 THEMES_TOKEN=dev-token \
 *     bunx playwright test tests/theme-pages.spec.ts --project=chromium
 *
 * Local engine only: it changes settings, adds fixture products and pages, and places orders.
 */
const STORE = process.env.THEMES_STORE ?? ''
const ENGINE = process.env.THEMES_ENGINE ?? ''
const TOKEN = process.env.THEMES_TOKEN ?? ''
const SHOTS = process.env.THEMES_SHOTS ?? ''
// Whether the engine was started selling premium themes (docs/theme-compatibility.md): `on`; `off` or unset, not.
const PAYWALL = (process.env.THEMES_PAYWALL ?? '') === 'on'
if (!['', 'on', 'off'].includes(process.env.THEMES_PAYWALL ?? '')) throw new Error('THEMES_PAYWALL is "on", "off" or unset')

test.skip(!STORE || !ENGINE || !TOKEN, 'THEMES_STORE, THEMES_ENGINE and THEMES_TOKEN are not set')

if (ENGINE && !['127.0.0.1', 'localhost', '[::1]'].includes(new URL(ENGINE).hostname)) {
	throw new Error(`THEMES_ENGINE must be a local engine (127.0.0.1, localhost or [::1]), not ${ENGINE}`)
}

/** The Themes screen's list on the engine: Default, the store themes, then the premium layouts. */
const PREMIUM = ['circuit', 'garnet', 'glow', 'hearth', 'heirloom', 'market-day', 'playground', 'ribbon', 'runway']
const STORE_THEMES = ['aurum', 'garden-bazaar']
const THEMES = [...STORE_THEMES, ...PREMIUM]
const VIEWPORTS = [
	{ name: '390', width: 390, height: 844 },
	{ name: '1440', width: 1440, height: 900 }
]
const MUG = 'theme-walk-mug'

const H = { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' }
async function admin(method: string, path: string, body?: unknown) {
	const res = await fetch(ENGINE + path, { method, headers: H, body: body === undefined ? undefined : JSON.stringify(body) })
	const text = await res.text()
	let data: any = null
	try {
		data = JSON.parse(text)
	} catch {
		/* 204 */
	}
	return { status: res.status, data: data?.data ?? data, text }
}

/** What the walk needs on a seeded dev store, made once and left for the next run. */
async function ensureFixtures() {
	const cats = await admin('GET', '/api/admin/categories?limit=200')
	let cat = (cats.data ?? []).find((c: any) => c.slug === 'theme-walk')
	if (!cat) cat = (await admin('POST', '/api/admin/categories', { slug: 'theme-walk', title: 'Theme walk' })).data
	expect(cat?.id, 'a category').toBeTruthy()
	const mug = await admin('GET', `/api/admin/products?search=${MUG}&limit=5`)
	let product = (mug.data ?? []).find((p: any) => p.slug === MUG)
	if (!product) {
		// Untracked stock, so the orders below never sell it out.
		const made = await admin('POST', '/api/admin/products', {
			slug: MUG,
			title: 'Theme walk mug',
			description: 'A mug the theme walk buys.',
			status: 'active',
			category_id: cat.id,
			variants: [{ sku: 'TWM-1', price_minor: 1200, track_inventory: false }]
		})
		expect(made.status, `make the mug: ${made.text}`).toBe(201)
		product = made.data
	}
	const cols = await admin('GET', '/api/admin/collections?limit=200')
	let col = (cols.data ?? []).find((c: any) => c.slug === 'theme-walk')
	if (!col) {
		col = (await admin('POST', '/api/admin/collections', { slug: 'theme-walk', title: 'Theme walk', description: 'Things the theme walk looks at.' }))
			.data
		await admin('PUT', `/api/admin/collections/${col.id}/products`, { product_ids: [product.id] })
	}
	const body =
		'<p>A small shop, packed by hand.</p><h2>How we work</h2><p>Every order is sent within two days.</p><ul><li>Packed by hand</li><li>Sent within two days</li></ul><p>Questions? <a href="/contact-us">Write to us</a>.</p>'
	for (const [slug, title] of [
		['about-us', 'About us'],
		['privacy-policy', 'Privacy policy']
	]) {
		const made = await admin('POST', '/api/admin/x/cms/pages', { slug, title, body, status: 'published', kind: 'page' })
		expect([201, 409], `page ${slug}: ${made.text}`).toContain(made.status)
	}
	const faqs = await admin('GET', '/api/admin/x/faq')
	if (!(faqs.data ?? []).length)
		await admin('POST', '/api/admin/x/faq', { question: 'How long does delivery take?', answer: 'Two to five days.', published: true })
}

/** "Sign in to shop" hides Add to bag from a guest; the walk turns it off and afterAll puts it back. */
async function signInToShop(enabled?: boolean) {
	const plugin = '/api/admin/plugins/sign-in-to-shop'
	if (enabled === undefined) {
		const was = await admin('GET', plugin)
		expect(was.status, 'read "sign in to shop"').toBe(200)
		return !!was.data?.enabled
	}
	const set = await admin('PATCH', plugin, { enabled })
	expect(set.status, `turn "sign in to shop" ${enabled ? 'on' : 'off'}`).toBe(200)
	return enabled
}

async function previewKey(theme: string) {
	const res = await admin('POST', `/api/admin/x/layouts/premium-themes/${theme}/preview`, {})
	expect(res.status, `preview key for ${theme}: ${res.text}`).toBe(201)
	return res.data.token as string
}

const shell = (page: Page) => page.locator('div[data-theme-source]').first()

async function wears(page: Page) {
	return (await shell(page).getAttribute('data-layout')) ?? (await shell(page).getAttribute('data-theme')) ?? 'default'
}

/**
 * Whether the active theme's own stylesheet (`<style id="theme-layout">`, the theme's styles.css) has a rule
 * for the first visible match of `selector`, or for its ::before or ::after, at this width. Rules under a
 * media query that does not apply now (another width, reduced motion) do not count, nor do states the
 * element is not in (:hover, :focus-visible). The default theme has no such sheet.
 */
async function dressed(page: Page, selector: string) {
	return page
		.locator(selector)
		.locator('visible=true')
		.first()
		.evaluate((el) => {
			const sheet = (document.getElementById('theme-layout') as HTMLStyleElement | null)?.sheet
			if (!sheet) return false
			const bare = (sel: string) => sel.replace(/::?(before|after|placeholder|marker|selection|-webkit-[a-z-]+)\b/g, '')
			const hits = (rules: CSSRuleList): boolean =>
				[...rules].some((r) => {
					if (r instanceof CSSStyleRule) {
						try {
							return el.matches(bare(r.selectorText))
						} catch {
							return false
						}
					}
					if (r instanceof CSSMediaRule && !matchMedia(r.conditionText).matches) return false
					return 'cssRules' in r ? hits((r as CSSGroupingRule).cssRules) : false
				})
			return hits(sheet.cssRules)
		})
}

function watchProblems(page: Page) {
	const problems: string[] = []
	page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`))
	page.on('console', (m) => {
		if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) problems.push(`console: ${m.text()}`)
	})
	page.on('response', (r) => {
		if (r.status() >= 400 && r.status() !== 404) problems.push(`${r.status()} ${r.request().method()} ${r.url()}`)
	})
	return () => problems
}

/**
 * The whole store as a guest on the theme this browser previews (or the default), answering the pages whose
 * hook element the theme leaves undressed. Every page is checked for the theme's attribute and for sideways
 * scroll on the way.
 */
async function walk(page: Page, theme: string, vp: { name: string; width: number }) {
	const undressed: string[] = []
	const overflow: string[] = []
	const missing: string[] = []
	const settle = async (where: string, ready: string) => {
		// A page without its hook element is noted and the walk goes on, so one run names every gap.
		const el = page.locator(ready).locator('visible=true').first()
		await el.waitFor({ timeout: 15_000 }).catch(() => missing.push(`${where}: ${ready}`))
		await page.waitForTimeout(350) // arrival fades are 150-300 ms
		expect(await wears(page), `${where}: the shell wears ${theme}`).toBe(theme)
		const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
		if (over > 0) overflow.push(`${where}: ${over}px`)
		if (SHOTS) await page.screenshot({ path: `${SHOTS}/${theme}-${vp.name}-${where}.png`, fullPage: vp.width < 768 })
	}
	const visit = async (path: string, where: string, ready: string, status = 200) => {
		const res = await page.goto(STORE + path)
		expect(res?.status(), path).toBe(status)
		await settle(where, ready)
	}
	const take = async (name: string, ...selectors: string[]) => {
		for (const s of selectors) {
			if (!(await page.locator(s).locator('visible=true').count())) missing.push(`${name}: ${s}`)
			else if (theme !== 'default' && !(await dressed(page, s))) undressed.push(`${name}: ${s}`)
		}
	}

	await visit('/', 'home', 'main')
	await take('header', 'header')
	await take('footer', 'footer')
	// On a phone, from home: a product page swaps the menu button for a back button.
	if (vp.width < 768) {
		const menu = page
			.getByRole('button', { name: /^menu$/i })
			.locator('visible=true')
			.first()
		if (await menu.count()) {
			await menu.click()
			await page.waitForTimeout(350)
			// The shared drawer, or a store theme's own menu (its button says it is open).
			if (await page.locator('.ed-drawer').locator('visible=true').count())
				await take('phone menu', '.ed-drawer', '.ed-drawer-head', '.ed-drawer-link')
			else if ((await menu.getAttribute('aria-expanded')) !== 'true') missing.push('phone menu: it does not open')
			if (SHOTS) await page.screenshot({ path: `${SHOTS}/${theme}-${vp.name}-menu.png` })
			await page.keyboard.press('Escape')
		} else if (theme !== 'garden-bazaar') {
			// Garden Bazaar's header lays its links out in rows on a phone, with no menu button.
			missing.push('phone menu: no menu button')
		}
	}

	await visit('/products', 'listing', '.ed-lh')
	await take('listing', '.ed-lh__title')
	// A theme may list categories as a side rail on phones (Market Day's categories_layout_mobile).
	await visit('/categories', 'categories', '.cat-card, .side-list')
	await take('categories', '.cat-card .cat-media, .side-list__cat')
	await visit('/categories/theme-walk', 'category', '.ed-lh')
	await visit('/collections', 'collections', '.coll-tile')
	await take('collections', '.coll-tile__media')
	await visit('/collections/theme-walk', 'collection', '.coll-page')
	await take('collection', '.coll-page h1')
	await visit(`/products/${MUG}`, 'product', 'main h1')

	await visit('/about-us', 'about', '.legal-page__title')
	await take('about', '.legal-page__title', '.legal-page__rule')
	await visit('/privacy-policy', 'privacy', '.legal-page__body')
	await take('policy', '.legal-page__body h2')
	await visit('/contact-us', 'contact', '.contact-page')
	await take('contact', '.contact-page .page-heading', '.contact-page :is(input, textarea)')
	await visit('/faqs', 'faqs', '.faq')
	await take('faqs', '.faq')
	await visit(`/no-such-page-t125-${theme}`, '404', 'main', 404)
	if (theme !== 'default') {
		await take('404', '.tnf__title')
	}

	// A whole guest checkout, paid on delivery.
	await page.goto(`${STORE}/products/${MUG}`)
	await Promise.all([
		page.waitForResponse((r) => r.request().method() === 'POST' && /\/carts\/[^/]+\/line-items$/.test(r.url()) && r.ok(), { timeout: 20_000 }),
		page
			.getByRole('button', { name: /add to bag/i })
			.first()
			.click()
	])
	await visit('/checkout/address', 'checkout-address', '.checkout-summary')
	await take('checkout address', '.checkout-summary', '.gb-checkout main input[name=firstName]')
	const main = page.locator('main')
	const fields = {
		firstName: 'Theme',
		lastName: 'Walk',
		email: `t125-${theme}-${vp.name}@example.com`,
		phone: '2025550123',
		address_1: '1 Test Street',
		zip: '62701',
		city: 'Springfield',
		state: 'IL'
	}
	for (const [name, value] of Object.entries(fields)) await main.locator(`input[name=${name}]`).fill(value)
	await main
		.getByRole('button', { name: /save & continue/i })
		.locator('visible=true')
		.first()
		.click()
	await page.waitForURL(/\/checkout\/payment/, { timeout: 20_000 })
	await settle('checkout-payment', '.checkout-option')
	await take('payment', '.checkout-option')
	await main.getByText('Cash on delivery').first().click()
	await main
		.getByRole('button', { name: /review order/i })
		.locator('visible=true')
		.first()
		.click()
	await expect(main.getByText('Review your order')).toBeVisible()
	await settle('checkout-review', 'main')
	await main
		.getByRole('button', { name: /confirm order/i })
		.locator('visible=true')
		.first()
		.click()
	await page.waitForURL(/\/checkout\/success/, { timeout: 30_000 })
	await settle('order-confirmation', '.order-done__mark')
	await take('order confirmation', '.order-done', '.order-done__mark')
	const orderNo = new URL(page.url()).searchParams.get('order_no')
	expect(orderNo, 'the order number').toBeTruthy()

	await visit(`/order-tracking?order=${orderNo}`, 'order-status', '.ord-card__head')
	await take('order status', '.ord-card', '.ord-card__head')
	await visit('/order-tracking', 'order-lookup', '.ord-lookup')
	await take('order lookup', '.ord-lookup__title', '.ord-lookup input')
	await visit(`/checkout/failed?order_no=${orderNo}`, 'payment-failed', '.order-done--failed')
	await take('payment failed', '.order-done--failed', '.order-done--failed .order-done__mark')

	return { undressed, overflow, missing }
}

async function openTheme(browser: Browser, theme: string, vp: { width: number; height: number }) {
	const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } })
	const page = await context.newPage()
	if (theme !== 'default') {
		await page.goto(`${STORE}/?theme_preview=${await previewKey(theme)}`)
		expect(await wears(page), `the preview wears ${theme}`).toBe(theme)
	}
	return { context, page }
}

test.describe('every listed theme as a whole store', () => {
	test.describe.configure({ mode: 'default', timeout: 180_000 })
	let wasSignInToShop: boolean | null = null

	test.beforeAll(async ({ browser }) => {
		test.setTimeout(300_000)
		await ensureFixtures()
		wasSignInToShop = await signInToShop()
		if (wasSignInToShop) await signInToShop(false)
		// The storefront keeps the store's settings, and its category list, for up to a minute: on a fresh
		// store the category made above is not on /categories until then, and the walk found no card there.
		for (let i = 0; i < 40; i++) {
			const html = await (await fetch(`${STORE}/products/${MUG}`)).text()
			const cats = await (await fetch(`${STORE}/categories`)).text()
			if (html.includes('Add to bag') && !html.includes('Sign in to see prices') && cats.includes('href="/theme-walk"')) break
			await new Promise((r) => setTimeout(r, 3000))
		}
		for (const vp of VIEWPORTS) {
			const { context, page } = await openTheme(browser, 'default', vp)
			const problems = watchProblems(page)
			const { overflow, missing } = await walk(page, 'default', vp)
			expect(missing, `default at ${vp.name}: hook elements not found`).toEqual([])
			expect(overflow, `default at ${vp.name}: sideways scroll`).toEqual([])
			expect(problems(), `default at ${vp.name}: console and page errors`).toEqual([])
			await context.close()
		}
	})

	test.afterAll(async () => {
		if (wasSignInToShop === true) await signInToShop(true)
	})

	for (const theme of THEMES) {
		for (const vp of VIEWPORTS) {
			test(`${theme} dresses every page at ${vp.name} px`, async ({ browser }) => {
				const { context, page } = await openTheme(browser, theme, vp)
				const problems = watchProblems(page)
				const { undressed, overflow, missing } = await walk(page, theme, vp)
				expect.soft(missing, `${theme} at ${vp.name}: hook elements not found`).toEqual([])
				expect.soft(undressed, `${theme} at ${vp.name}: elements the theme's styles.css never dresses`).toEqual([])
				expect(overflow, `${theme} at ${vp.name}: sideways scroll`).toEqual([])
				expect(problems(), `${theme} at ${vp.name}: console and page errors`).toEqual([])
				await context.close()
			})
		}
	}
})

test.describe('preview before purchase', () => {
	test('every listed theme previews on the store without buying it or changing the live theme', async ({ browser }) => {
		test.setTimeout(240_000)
		const list = await admin('GET', '/api/admin/x/layouts/premium-themes')
		expect(list.status).toBe(200)
		const designs = (list.data as any[]).filter((t) => !t.demo_url)
		// The engine sells premium themes only when it can take the money: a price
		// (GOCOMMERCE_PREMIUM_THEME_PRICE), open sign-up (GOCOMMERCE_SIGNUP) and the install's own online
		// checkout (GOCOMMERCE_PRO_PAYMENT=cashfree with its Pro keys, the store listed while in test mode).
		// A price alone lists none. Without the paywall an ungranted theme is still shut, only with the
		// older "request access" refusal, so the preview is checked either way. Which one this engine is
		// comes from how it was started (THEMES_PAYWALL), never from the list under test, so a theme that
		// loses its price, or gains one, fails here.
		const paywall = PAYWALL
		for (const id of PREMIUM) {
			const t = designs.find((d) => d.id === id)
			expect(t, `${id} is listed`).toBeTruthy()
			if (paywall) expect(t.price?.total_minor, `${id}: priced (THEMES_PAYWALL=on)`).toBeGreaterThan(0)
			else expect(t.price, `${id}: no price (THEMES_PAYWALL is not on)`).toBeUndefined()
			expect(t.granted, `${id}: not bought or granted`).toBe(false)
		}
		// Compared as data, not as text: two answers with the same fields came back in a
		// different order, and a string compare failed on that alone.
		const live = async () => (await (await fetch(`${ENGINE}/x/layouts/theme`)).json()).data
		const before = await live()

		const shopper = await browser.newContext({ viewport: { width: 390, height: 844 } })
		const shopperPage = await shopper.newPage()
		for (const theme of THEMES) {
			const { context, page } = await openTheme(browser, theme, { width: 390, height: 844 })
			for (const path of ['/', '/products', `/products/${MUG}`, '/checkout/cart', `/no-such-page-${theme}`]) {
				await page.goto(STORE + path)
				expect(await wears(page), `${theme} preview on ${path}`).toBe(theme)
			}
			await page.goto(STORE + '/')
			if (SHOTS) await page.screenshot({ path: `${SHOTS}/preview-${theme}.png` })
			await context.close()
			// A shopper with no key sees the store as it is.
			await shopperPage.goto(STORE + '/')
			expect(await wears(shopperPage), `a shopper while ${theme} is previewed`).toBe('default')
			expect(await live(), `the live theme after previewing ${theme}`).toEqual(before)
			if (PREMIUM.includes(theme)) {
				// Previewing opened nothing: using it is still refused, and behind the paywall it asks to be bought.
				const use = await admin('POST', `/api/admin/x/layouts/premium-themes/${theme}/use`, {})
				expect(use.status, `${theme}: use before buying`).toBe(403)
				expect(use.text, `${theme}: use before buying`).toContain(paywall ? 'premium_theme_payment_required' : 'not open to your store yet')
			}
		}
		await shopper.close()
	})
})

test.describe("the panel's Themes screen", () => {
	test('offers a Preview on every listed theme and opens the store wearing it', async ({ browser }) => {
		test.setTimeout(240_000)
		// An engine built without the panel (`-tags no_admin`, or no admin build) has nothing to click.
		const panel = await fetch(`${ENGINE}/dash/themes`)
		test.skip(!panel.ok || !(panel.headers.get('content-type') ?? '').includes('html'), 'this engine serves no panel')
		const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
		// The address the editor keeps for the store's storefront, as a merchant types it there.
		await context.addInitScript((store) => localStorage.setItem('gocommerce.storefront-address', store), STORE)
		const page = await context.newPage()
		await page.goto(`${ENGINE}/`)
		await page.fill('input[name=identity]', process.env.THEMES_PANEL_EMAIL ?? 'admin@example.com')
		await page.keyboard.press('Enter')
		await page.fill('input[type=password]', process.env.THEMES_PANEL_PASSWORD ?? 'devpassword')
		await page.keyboard.press('Enter')
		await page.waitForURL(/\/dash/, { timeout: 20_000 })
		await page.goto(`${ENGINE}/dash/themes`)
		const names: Record<string, string> = {
			aurum: 'Aurum',
			'garden-bazaar': 'Garden Bazaar',
			circuit: 'Circuit',
			garnet: 'Garnet',
			glow: 'Glow',
			hearth: 'Hearth',
			heirloom: 'Heirloom',
			'market-day': 'Market Day',
			playground: 'Playground',
			ribbon: 'Ribbon',
			runway: 'Runway'
		}
		for (const theme of THEMES) {
			const button = page.locator(`button.btn[aria-label^="Preview ${names[theme]}"]`).first()
			await expect(button, `${theme}: a Preview button`).toBeVisible({ timeout: 20_000 })
			const [tab] = await Promise.all([context.waitForEvent('page', { timeout: 20_000 }), button.click()])
			await tab.waitForLoadState('load')
			await expect.poll(() => wears(tab), { message: `${theme}: the tab the panel opened`, timeout: 20_000 }).toBe(theme)
			await tab.close()
		}
		await context.close()
	})
})
