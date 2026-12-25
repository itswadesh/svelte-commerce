import { test, expect, type Page, type BrowserContext } from '@playwright/test'

// A shopper who refreshes the home page sees it exactly as it was, wherever they were on it, and
// nothing moves once it is drawn (a store's reports, 25 Dec 2026: "the homepage shakes after a
// refresh", first on a phone scrolled down, then on a Windows laptop at the top, after every F5 and
// Ctrl+F5). Three causes so far:
// - The footer's text waited on an async sanitizer, so the server's page had an empty block that grew
//   about 192 px after hydration: the restored scroll was clamped against the shorter page (PR 635).
// - The header logo held a fixed 3:1 box until the picture arrived and then took its own shape; on a
//   store with a nearly square logo the menu beside it jumped 69 px on every hard reload. The server
//   now reads the logo's shape (logo-shape.ts), so the box is right from the first paint.
// - The store font was asked for only once text was laid out, after a 100 KB <head>, so a reload drew
//   in the fallback face and re-wrapped in the store's font. It is preloaded now (font-css.ts).
// Real web fonts load here: the font is one of the causes, so the spec must not hide it.
// Run against a built store whose footer has an about text and whose header has a logo, for example
// the live data of the store that reported it:
// `PLAYWRIGHT_BASE_URL=http://127.0.0.1:4322 npx playwright test reload-scroll-shift --project=chromium`.

const RELOADS = 10

type Frame = { t: number; y: number; logo: number; menu: number }

declare global {
	interface Window {
		__shifts: { value: number; sources: string }[]
		__frames: Frame[]
	}
}

// Every reload records its layout shifts, and per frame for 3 s: scrollY, the header logo's width and
// where the header menu starts. A box that changes after the page is drawn is what the shopper sees
// move, even when it moves too little of the page to count much in CLS (the menu's 69 px was 0.0026).
async function record(context: BrowserContext) {
	await context.addInitScript(() => {
		window.__shifts = []
		window.__frames = []
		new PerformanceObserver((list) => {
			for (const entry of list.getEntries() as (PerformanceEntry & {
				value: number
				hadRecentInput: boolean
				sources?: { node?: Node | null }[]
			})[]) {
				if (entry.hadRecentInput) continue
				const sources = (entry.sources ?? [])
					.map((s) => (s.node instanceof Element ? (s.node.getAttribute('class') ?? '').split(' ')[0] || s.node.nodeName : (s.node?.nodeName ?? '')))
					.join(',')
				window.__shifts.push({ value: entry.value, sources })
			}
		}).observe({ type: 'layout-shift', buffered: true })
		const tick = () => {
			const logo = document.querySelector('header .site-brand img')?.getBoundingClientRect()
			const menu = document.querySelector('header nav.site-menu a')?.getBoundingClientRect()
			// -1 for a box not drawn yet, or not drawn at this width (the menu is a desktop row).
			window.__frames.push({
				t: Math.round(performance.now()),
				y: Math.round(scrollY),
				logo: logo?.width ? Math.round(logo.width) : -1,
				menu: menu?.width ? Math.round(menu.x) : -1
			})
			if (performance.now() < 3000) requestAnimationFrame(tick)
		}
		requestAnimationFrame(tick)
	})
}

async function scrollToBottom(page: Page) {
	// Scroll in steps, as a shopper does, so lazy sections below load and the page reaches its height.
	for (let i = 0; i < 40; i++) {
		const done = await page.evaluate(() => {
			const before = scrollY
			scrollBy(0, innerHeight)
			return scrollY === before
		})
		if (done) break
		await page.waitForTimeout(150)
	}
	await expect
		.poll(async () => {
			const h = await page.evaluate(() => document.documentElement.scrollHeight)
			await page.waitForTimeout(400)
			await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
			return h === (await page.evaluate(() => document.documentElement.scrollHeight))
		})
		.toBe(true)
	await page.waitForTimeout(600)
	return page.evaluate(() => Math.round(scrollY))
}

test('the footer text is in the page the server sends', async ({ browser }) => {
	// Without it the reloads below would pass on a store that has nothing in the footer to grow.
	const context = await browser.newContext({ javaScriptEnabled: false })
	const page = await context.newPage()
	await page.goto('/')
	expect((await page.locator('footer .foot-brand .prose').first().textContent())?.trim(), 'the footer about text').toBeTruthy()
	expect(await page.locator('header .site-brand img').count(), 'a header logo').toBe(1)
	await context.close()
})

const PROFILES = {
	// The phone width without touch emulation: Chromium's emulated touch drops `pointer: coarse` while
	// the page unloads, so its 44 px controls turn 40 px and the page is 16 px shorter at the moment
	// the scroll position is saved. A real phone keeps its pointer; the layout is the same.
	phone: { viewport: { width: 375, height: 812 }, cpu: 1 },
	// A mid-range Android phone: small screen, CPU four times slower.
	android: { viewport: { width: 360, height: 640 }, cpu: 4 },
	// A Windows laptop: a 1920×1080 screen at 125%, CPU twice slower.
	laptop: { viewport: { width: 1536, height: 864 }, deviceScaleFactor: 1.25, cpu: 2 },
	desktop: { viewport: { width: 1440, height: 900 }, cpu: 1 }
} as const

for (const [name, profile] of Object.entries(PROFILES)) {
	for (const where of ['top', 'bottom'] as const) {
		for (const cache of ['cold', 'warm'] as const) {
			test.describe(`${name}, refreshing at the ${where}, ${cache} cache`, () => {
				test.use({
					viewport: profile.viewport,
					deviceScaleFactor: 'deviceScaleFactor' in profile ? profile.deviceScaleFactor : 1
				})

				test(`the home page keeps the place and nothing moves`, async ({ page, context }) => {
					test.setTimeout(RELOADS * 20_000 + 30_000)
					await record(context)
					// On a cold reload the pictures come late, as on mobile data: what has no box of its own
					// before its picture arrives (the logo had none) then moves what is beside it.
					if (cache === 'cold') {
						await context.route(/\.(jpe?g|png|webp|avif)(\?|$)|\/cdn-cgi\/image\//, async (route) => {
							await new Promise((resolve) => setTimeout(resolve, 800))
							await route.continue()
						})
					}
					const cdp = await context.newCDPSession(page)
					if (profile.cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: profile.cpu })
					await page.goto('/', { waitUntil: 'load' })
					await page.waitForTimeout(1500)

					const results: { before: number; after: number; cls: number; sources: string; logo: number; menu: number; ys: number[] }[] = []
					for (let i = 0; i < RELOADS; i++) {
						let before = 0
						if (where === 'bottom') before = await scrollToBottom(page)
						else await page.evaluate(() => scrollTo(0, 0))
						// A cold reload is Ctrl+F5: nothing comes from the cache.
						if (cache === 'cold') await Promise.all([page.waitForEvent('load'), cdp.send('Page.reload', { ignoreCache: true })])
						else await page.reload({ waitUntil: 'load' })
						await page.waitForLoadState('networkidle').catch(() => {})
						await page.waitForTimeout(1500)
						const { after, shifts, frames } = await page.evaluate(() => ({ after: Math.round(scrollY), shifts: window.__shifts, frames: window.__frames }))
						const spread = (pick: (f: Frame) => number) => {
							const seen = frames.map(pick).filter((v) => v >= 0)
							return seen.length ? Math.max(...seen) - Math.min(...seen) : 0
						}
						results.push({
							before,
							after,
							cls: shifts.reduce((sum, s) => sum + s.value, 0),
							sources: [...new Set(shifts.map((s) => s.sources))].join(' '),
							logo: spread((f) => f.logo),
							menu: spread((f) => f.menu),
							ys: [...new Set(frames.map((f) => f.y))]
						})
					}
					console.log(
						`${name} ${where} ${cache}: ${results.map((r) => `cls=${r.cls.toFixed(4)} y=${r.before}->${r.after} logo±${r.logo} menu±${r.menu}${r.sources ? ` [${r.sources}]` : ''}`).join(' | ')}`
					)
					for (const [i, r] of results.entries()) {
						expect(r.cls, `reload ${i + 1}: layout shift from ${r.sources}`).toBeLessThan(0.01)
						expect(Math.abs(r.after - r.before), `reload ${i + 1}: scrollY ${r.before} before, ${r.after} after`).toBeLessThanOrEqual(2)
						expect(r.logo, `reload ${i + 1}: the header logo changed width by ${r.logo} px`).toBeLessThanOrEqual(1)
						// A few pixels is the fallback face giving way to the store's font in a frame the
						// shopper may not see; the logo's box changing moved the menu 69 px.
						expect(r.menu, `reload ${i + 1}: the header menu moved ${r.menu} px`).toBeLessThanOrEqual(4)
						if (where === 'top') expect(r.ys, `reload ${i + 1}: the page scrolled while loading at the top`).toEqual([0])
					}
				})
			})
		}
	}
}
