import { test, expect, type Page } from '@playwright/test'

// A shopper who refreshes lower down the home page lands where they were, and nothing moves under
// them (a store's report, 25 Dec 2026: "the homepage shakes after a refresh"). The footer's text used
// to wait on an async sanitizer, so the server's page had an empty block that grew about 192 px after
// hydration: the restored scroll position was clamped against the shorter page, then the content
// shifted (CLS 0.20 at 375 px). Run against a built store whose footer has an about text:
// `PLAYWRIGHT_BASE_URL=http://127.0.0.1:4310 npx playwright test reload-scroll-shift --project=chromium`.

const RELOADS = 10

declare global {
	interface Window {
		__shifts: { value: number; sources: string }[]
	}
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

for (const [width, height] of [
	[375, 812],
	[1440, 900]
] as const) {
	for (const cache of ['cold', 'warm'] as const) {
		test.describe(`at ${width}px, ${cache} cache`, () => {
			// The phone width without touch emulation: Chromium's emulated touch drops `pointer: coarse` while
			// the page unloads, so its 44 px controls turn 40 px and the page is 16 px shorter at the moment
			// the scroll position is saved. A real phone keeps its pointer; the layout is the same.
			test.use({ viewport: { width, height } })

			test(`refreshing at the bottom of the home page keeps the place and shifts nothing`, async ({ page, context }) => {
				test.setTimeout(RELOADS * 15_000 + 30_000)
				await context.addInitScript(() => {
					window.__shifts = []
					new PerformanceObserver((list) => {
						for (const entry of list.getEntries() as (PerformanceEntry & {
							value: number
							hadRecentInput: boolean
							sources?: { node?: Node | null }[]
						})[]) {
							if (entry.hadRecentInput) continue
							const sources = (entry.sources ?? [])
								.map((s) =>
									s.node instanceof Element ? (s.node.getAttribute('class') ?? '').split(' ')[0] || s.node.nodeName : (s.node?.nodeName ?? '')
								)
								.join(',')
							window.__shifts.push({ value: entry.value, sources })
						}
					}).observe({ type: 'layout-shift', buffered: true })
				})
				// Web fonts stay on their fallback for the whole run. A font that arrives after the first paint
				// re-wraps text and moves what is below it: a different cause from the one this guards
				// (at 375 px, some cold reloads shift 0.02 that way), and one that depends on network timing.
				await context.route(/fonts\.(googleapis|gstatic)\.com|\.woff2?(\?|$)/, (route) => route.abort())
				const cdp = await context.newCDPSession(page)
				await page.goto('/', { waitUntil: 'load' })
				await page.waitForTimeout(1500)

				const results: { before: number; after: number; cls: number; sources: string }[] = []
				for (let i = 0; i < RELOADS; i++) {
					const before = await scrollToBottom(page)
					if (cache === 'cold') await cdp.send('Network.clearBrowserCache')
					await page.reload({ waitUntil: 'load' })
					await page.waitForLoadState('networkidle').catch(() => {})
					await page.waitForTimeout(1500)
					const { after, shifts } = await page.evaluate(() => ({ after: Math.round(scrollY), shifts: window.__shifts }))
					results.push({
						before,
						after,
						cls: shifts.reduce((sum, s) => sum + s.value, 0),
						sources: [...new Set(shifts.map((s) => s.sources))].join(' ')
					})
				}
				console.log(
					`${width}px ${cache}: ${results.map((r) => `cls=${r.cls.toFixed(4)} y=${r.before}->${r.after}${r.sources ? ` [${r.sources}]` : ''}`).join(' | ')}`
				)
				for (const [i, r] of results.entries()) {
					expect(r.cls, `reload ${i + 1}: layout shift from ${r.sources}`).toBeLessThan(0.01)
					expect(Math.abs(r.after - r.before), `reload ${i + 1}: scrollY ${r.before} before, ${r.after} after`).toBeLessThanOrEqual(2)
				}
			})
		})
	}
}
