import { expect, test, type Page } from '@playwright/test'

/**
 * The premium whole-store themes without their own spec (heirloom has heirloom-theme.spec.ts), each at
 * 360 and 1440 px against a real engine: home carries the theme's data-layout, a product page loads,
 * /checkout/address renders, and an unknown address answers 404 with the shared themed missing page
 * (ThemeNotFound, `tnf__` classes), with no console or page errors and no sideways scroll.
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
test.beforeAll(async () => {
	product = await firstProductPath()
})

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
			expect(problems.filter((p) => !/404 \(Not Found\)/.test(p)), 'console and page errors').toEqual([])
			await context.close()
		})
	}
}
