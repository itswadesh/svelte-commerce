import { expect, test, type Page } from '@playwright/test'

/**
 * The premium whole-store themes without their own spec (heirloom has heirloom-theme.spec.ts), each at
 * 360 and 1440 px against a real engine: home carries the theme's data-layout, a product page loads,
 * /checkout/address renders, and an unknown address answers 404 with the shared themed missing page
 * (ThemeNotFound, `tnf__` classes), with no console or page errors and no sideways scroll.
 *
 * Then the bag, search and account pages for every theme a preview key can name (the layouts, Heirloom
 * among them, and the store themes Aurum and Garden Bazaar), at 390 and 1440 px (T103): sign-in, sign-up,
 * the account home, menu, profile, orders and addresses, the empty and the filled bag, search results,
 * no results and the header's search dialog. Each one's hook element must look different from the same
 * element on the default theme (its computed shape, rules and type, not only the palette the preview
 * brings), with no console errors and no sideways scroll. `THEMES_SHOTS=<dir>` saves a screenshot of each.
 *
 * The theme is picked the way the panel's "Preview theme" button does: the engine's short-lived preview
 * key for the theme is opened as `/?theme_preview=<key>`, which keeps it in this browser's cookie only.
 * Nothing is published, so the specs run in parallel and never wait for the 30 s live-theme cache.
 * A preview needs no grant, only the theme editor module (`-layouts`, which `dev.ps1 -All` starts).
 *
 *   THEMES_STORE=http://127.0.0.1:4303 THEMES_ENGINE=http://127.0.0.1:8090 THEMES_TOKEN=dev-token \
 *     bun run test:themes
 *
 * The engine must be a local or CI one, seeded (`dev.ps1 -Seed`). Skipped when the variables are unset.
 */
const STORE = process.env.THEMES_STORE ?? ''
const ENGINE = process.env.THEMES_ENGINE ?? ''
const TOKEN = process.env.THEMES_TOKEN ?? ''

test.skip(!STORE || !ENGINE || !TOKEN, 'THEMES_STORE, THEMES_ENGINE and THEMES_TOKEN are not set')

// The bag walk below changes a store setting and signs up shoppers, so it runs only against a throwaway
// engine on this machine, never a live one.
if (ENGINE && !['127.0.0.1', 'localhost', '[::1]'].includes(new URL(ENGINE).hostname)) {
	throw new Error(`THEMES_ENGINE must be a local engine (127.0.0.1, localhost or [::1]), not ${ENGINE}`)
}

const THEMES = ['circuit', 'garnet', 'glow', 'hearth', 'market-day', 'playground', 'ribbon', 'runway']
const VIEWPORTS = [
	{ name: '360', width: 360, height: 780 },
	{ name: '1440', width: 1440, height: 900 }
]

async function previewKey(theme: string) {
	const res = await fetch(`${ENGINE}/api/admin/x/layouts/premium-themes/${theme}/preview`, {
		method: 'POST',
		headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
		body: '{}'
	})
	expect(res.status, `preview key for ${theme}`).toBe(201)
	return ((await res.json()) as { data: { token: string } }).data.token
}

async function firstProductPath() {
	const res = await fetch(`${ENGINE}/api/products?limit=1`)
	const body = (await res.json()) as { data: { slug: string }[] }
	expect(body.data.length, 'the engine needs a product (dev.ps1 -Seed)').toBeGreaterThan(0)
	return `/products/${body.data[0].slug}`
}

const shell = (page: Page) => page.locator('div[data-theme-source]').first()

async function expectNoSidewaysScroll(page: Page, where: string) {
	const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
	expect(over, `${where}: horizontal overflow in px`).toBeLessThanOrEqual(0)
}

let product = ''

/** Home, a product, the address step and the missing page per theme; declared inside the group below. */
function previewTests() {
	for (const theme of THEMES) {
		for (const vp of VIEWPORTS) {
			test(`${theme} at ${vp.name} px`, async ({ browser }) => {
				const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } })
				const page = await context.newPage()
				const problems: string[] = []
				page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`))
				page.on('console', (m) => {
					if (m.type() === 'error') problems.push(`console: ${m.text()}`)
				})

				// The key goes into this browser's cookie and the visit moves on to the clean address.
				await page.goto(`${STORE}/?theme_preview=${await previewKey(theme)}`)
				await expect(shell(page)).toHaveAttribute('data-layout', theme)
				await expectNoSidewaysScroll(page, 'home')

				for (const path of [product, '/checkout/address']) {
					const res = await page.goto(STORE + path)
					expect(res?.status(), path).toBe(200)
					await expect(shell(page), path).toHaveAttribute('data-layout', theme)
					await expect(page.locator('main').first(), path).toBeVisible()
					await expectNoSidewaysScroll(page, path)
				}

				const missing = await page.goto(STORE + '/no-such-page-' + theme)
				expect(missing?.status(), 'unknown address').toBe(404)
				await expect(shell(page)).toHaveAttribute('data-layout', theme)
				await expect(page.locator('.tnf').first()).toBeVisible()
				await expect(page.locator('.tnf__btn, .tnf__link').first()).toBeVisible()
				await expectNoSidewaysScroll(page, '404')

				// A 404 logs its own failed request in Chromium; that is the page being missing, not a fault.
				expect(
					problems.filter((p) => !/404 \(Not Found\)/.test(p)),
					'console and page errors'
				).toEqual([])
				await context.close()
			})
		}
	}
}

// ---------- The bag, search and account pages (T103) ----------

/** Every theme a preview key can name: the layouts and the two store themes. The Litekart themes are
 *  picked by the store record, which a GoCommerce store does not carry, so no preview reaches them. */
const PAGE_THEMES = ['aurum', 'circuit', 'garden-bazaar', 'garnet', 'glow', 'hearth', 'heirloom', 'market-day', 'playground', 'ribbon', 'runway']
const PAGE_VIEWPORTS = [
	{ name: '390', width: 390, height: 844 },
	{ name: '1440', width: 1440, height: 900 }
]
const SHOTS = process.env.THEMES_SHOTS ?? ''
const PASSWORD = 'Theme-check-2026!'

// What a theme decides about an element, leaving out what the preview's palette and faces change on
// their own (text colour, font family), so a page the theme never dressed cannot pass on tokens alone.
const LOOK = [
	'borderTopLeftRadius',
	'borderTopWidth',
	'borderTopStyle',
	'borderTopColor',
	'backgroundColor',
	'backgroundImage',
	'boxShadow',
	'textTransform',
	'letterSpacing',
	'fontStyle',
	'transform'
] as const

type Looks = Record<string, string>

/** The look of every element `selector` matches (the first few), with its ::before and ::after, as one string. */
async function lookOf(page: Page, selector: string) {
	const el = page.locator(selector).first()
	await expect(el, selector).toBeVisible()
	return el.evaluate(
		(node, props) => {
			const part = (pseudo?: string) => {
				const cs = getComputedStyle(node, pseudo)
				if (pseudo && (cs.content === 'none' || cs.content === 'normal')) return ''
				return props.map((p) => `${p}=${cs[p as keyof CSSStyleDeclaration]}`).join(';') + (pseudo ? `;content=${cs.content}` : '')
			}
			return [part(), part('::before'), part('::after')].join('|')
		},
		LOOK as unknown as string[]
	)
}

async function expectSettled(page: Page, where: string) {
	await expect(page.locator('main').first(), where).toBeVisible()
	await page.waitForTimeout(300) // the 240 ms arrival fade
	const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
	expect(over, `${where}: horizontal overflow in px`).toBeLessThanOrEqual(0)
}

async function shoot(page: Page, theme: string, vp: string, name: string) {
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/${theme}-${vp}-${name}.png` })
}

let singleVariant = ''
async function singleVariantPath() {
	if (singleVariant) return singleVariant
	const res = await fetch(`${ENGINE}/api/products?limit=50`)
	const body = (await res.json()) as { data: { slug: string; variants?: unknown[] }[] }
	const one = body.data.find((p) => p.slug === 'enamel-mug') ?? body.data.find((p) => (p.variants ?? []).length === 1)
	expect(one, 'the engine needs a product with one variant (dev.ps1 -Seed has the enamel mug)').toBeTruthy()
	singleVariant = `/products/${one!.slug}`
	return singleVariant
}

/**
 * Walks the bag, search and account pages as a new shopper, on the theme this browser previews (or the
 * default), and answers each page's look. `layout` is the theme's own attribute, checked on every page.
 */
async function walkPages(page: Page, theme: string | null, vp: { name: string; width: number }) {
	const looks: Looks = {}
	const tag = theme ?? 'default'
	const onTheme = async (where: string) => {
		if (!theme) return
		const attr = (await shell(page).getAttribute('data-layout')) ?? (await shell(page).getAttribute('data-theme'))
		expect(attr, `${where}: the shell wears ${theme}`).toBe(theme)
	}
	// `ready` is the page's own hook element: some pages draw it only once their data loads.
	const visit = async (path: string, name: string, ready: string) => {
		const res = await page.goto(STORE + path)
		expect(res?.status(), path).toBe(200)
		await onTheme(path)
		await expect(page.locator(ready).first(), `${path}: ${ready}`).toBeVisible()
		await expectSettled(page, path)
		await shoot(page, tag, vp.name, name)
	}

	// Sign-in: the account sends a guest to the sign-in dialog.
	await page.goto(STORE + '/my')
	await expect(page.locator('.auth-panel').first(), 'sign-in dialog').toBeVisible()
	await onTheme('sign-in')
	await page.waitForTimeout(300)
	looks['sign-in'] = await lookOf(page, '.auth-panel')
	await shoot(page, tag, vp.name, 'sign-in')

	// Search: results, no results and the header's dialog.
	await visit('/products?search=mug', 'search', '.ed-plp--search .ed-lh')
	looks['search'] = (await lookOf(page, '.ed-plp--search .ed-lh')) + (await lookOf(page, '.ed-plp--search .ed-lh__title'))
	await visit('/products?search=no-such-thing-t103', 'search-empty', '.ed-empty')
	looks['no results'] = await lookOf(page, '.ed-empty')
	const searchButton = page.locator('.head-search button').locator('visible=true').first()
	if (await searchButton.count()) {
		await searchButton.click()
		await expect(page.locator('.search-dialog').first()).toBeVisible()
		await page.waitForTimeout(300)
		looks['search dialog'] = await lookOf(page, '.search-dialog')
		await shoot(page, tag, vp.name, 'search-dialog')
		await page.keyboard.press('Escape')
	}

	// The empty bag, then a filled one.
	await visit('/checkout/cart', 'bag-empty', '.cart-empty')
	looks['empty bag'] = await lookOf(page, '.cart-empty__icon')
	await page.goto(STORE + (await singleVariantPath()))
	// Waits for the bag to take it; a store theme's own header has no shared bag badge to read.
	await Promise.all([
		page.waitForResponse((r) => r.request().method() === 'POST' && /\/carts\/[^/]+\/line-items$/.test(r.url()) && r.ok(), { timeout: 20_000 }),
		page
			.getByRole('button', { name: /add to bag/i })
			.first()
			.click()
	])
	await visit('/checkout/cart', 'bag', '.cart-line')
	looks['bag'] = (await lookOf(page, '.cart-summary')) + (await lookOf(page, '.cart-lines'))

	// Sign-up, which signs the new shopper in.
	await visit('/auth/signup', 'sign-up', '.auth-page .auth-panel')
	looks['sign-up'] = await lookOf(page, '.auth-page .auth-panel')
	const form = page.locator('form[aria-label="Sign up form"]')
	await form.locator('input[name=firstName]').fill('Theme')
	await form.locator('input[name=lastName]').fill('Check')
	await form.locator('input[name=email]').fill(`t103-${tag}-${vp.name}-${Date.now()}@example.com`)
	await form.locator('input[name=password]').fill(PASSWORD)
	await form.locator('input[name=confirmPassword]').fill(PASSWORD)
	const [registered] = await Promise.all([
		page.waitForResponse((r) => r.url().endsWith('/x/identity/register'), { timeout: 20_000 }),
		form.locator('button[type=submit]').click()
	])
	expect(registered.status(), `sign-up: ${await registered.text().catch(() => '')}`).toBeLessThan(400)
	await page.waitForURL(/\/auth\/signup\/success/, { timeout: 20_000 })

	// The account pages.
	await visit('/my', 'account', '.acct-hello')
	looks['account'] = await lookOf(page, '.acct-hello')
	looks['account tile'] = await lookOf(page, '.acct-tile')
	if (vp.width >= 768) looks['account menu'] = await lookOf(page, '.acct-nav__link[aria-current="page"]')
	await visit('/my/profile', 'profile', '.acct-form')
	looks['profile'] = await lookOf(page, '.acct-form')
	await visit('/my/orders', 'orders', '.acct-empty')
	looks['orders'] = await lookOf(page, '.acct-empty .rounded-full.border')
	await visit('/my/addresses', 'addresses', '.acct-empty')
	looks['addresses'] = await lookOf(page, '.acct-empty .rounded-full.border')
	return looks
}

function watchProblems(page: Page) {
	const problems: string[] = []
	page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`))
	page.on('console', (m) => {
		// A failed request logs a line with no address; the response below names it instead.
		if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) problems.push(`console: ${m.text()}`)
	})
	// A 404 is a missing thing being missing (the product page's optional extras ask for some).
	page.on('response', (r) => {
		// A new sign-up has not verified its email, so the engine will not hand it the guest bag
		// (GoCommerce identity, errEmailUnverified): the identity rule at work, not a theme fault.
		if (r.status() === 403 && r.url().endsWith('/x/identity/me/carts')) return
		if (r.status() >= 400 && r.status() !== 404) problems.push(`${r.status()} ${r.request().method()} ${r.url()}`)
	})
	return () => problems
}

const defaultLooks: Record<string, Looks> = {}

/** Reads or sets the "sign in to shop" plugin on the engine. */
async function signInToShop(enabled?: boolean) {
	const plugin = `${ENGINE}/api/admin/plugins/sign-in-to-shop`
	if (enabled === undefined) {
		const was = await fetch(plugin, { headers: { authorization: `Bearer ${TOKEN}` } })
		expect(was.status, 'read "sign in to shop"').toBe(200)
		return ((await was.json()) as { data: { enabled: boolean } }).data.enabled
	}
	const set = await fetch(plugin, {
		method: 'PATCH',
		headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
		body: JSON.stringify({ enabled })
	})
	expect(set.status, `turn "sign in to shop" ${enabled ? 'on' : 'off'}`).toBe(200)
	return enabled
}

// Every test in this file needs a guest who can shop, and the members flow leaves "sign in to shop" on.
// One worker runs them all in turn, so the setting is read once, turned off once and put back once, after
// the last of them, rather than by each worker while another is still mid-walk.
test.describe('with "sign in to shop" off', () => {
	test.describe.configure({ mode: 'default', timeout: 120_000 })
	let wasOn: boolean | null = null

	test.beforeAll(async () => {
		test.setTimeout(150_000)
		wasOn = await signInToShop()
		if (wasOn) await signInToShop(false)
		product = await firstProductPath()
		// The storefront keeps the store and its settings for up to a minute.
		const single = await singleVariantPath()
		for (let i = 0; i < 40; i++) {
			const html = await (await fetch(STORE + single)).text()
			if (html.includes('Add to bag') && !html.includes('Sign in to see prices')) break
			await new Promise((r) => setTimeout(r, 3000))
		}
	})

	test.afterAll(async () => {
		if (wasOn) await signInToShop(true)
	})

	previewTests()

	test.describe('the bag, search and account pages', () => {
		test.beforeAll(async ({ browser }) => {
			test.setTimeout(240_000)
			for (const vp of PAGE_VIEWPORTS) {
				const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } })
				const page = await context.newPage()
				await page.goto(`${STORE}/`)
				await expect(shell(page)).not.toHaveAttribute('data-layout', /.+/)
				defaultLooks[vp.name] = await walkPages(page, null, vp)
				await context.close()
			}
		})

		for (const theme of PAGE_THEMES) {
			for (const vp of PAGE_VIEWPORTS) {
				test(`${theme} dresses the bag, search and account at ${vp.name} px`, async ({ browser }) => {
					const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } })
					const page = await context.newPage()
					const problems = watchProblems(page)
					await page.goto(`${STORE}/?theme_preview=${await previewKey(theme)}`)
					const looks = await walkPages(page, theme, vp)
					const base = defaultLooks[vp.name]
					for (const [name, look] of Object.entries(looks)) {
						expect(look, `${theme} ${name}: looks just like the default theme`).not.toBe(base[name])
					}
					// Every page the default theme has, but the header's search dialog: Aurum and Garden Bazaar draw
					// their own header, whose search is part of it (and themed with it).
					const own = ['aurum', 'garden-bazaar'].includes(theme)
					const want = Object.keys(base).filter((k) => !(own && k === 'search dialog'))
					expect(Object.keys(looks).sort(), `${theme}: the same pages as the default theme`).toEqual(want.sort())
					expect(problems(), 'console and page errors').toEqual([])
					await context.close()
				})
			}
		}
	})
})
