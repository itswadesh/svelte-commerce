import { test, expect, type Page, type Request } from '@playwright/test'

// A fresh visit to a store with a Meta pixel and Klaviyo on asks nothing of any third party until
// the shopper presses "Accept all" in the cookie banner: no pixel, no Klaviyo, no Google font. In
// India as in Europe (consent.ts), so the browser's time zone is India's.
//
// It switches the store's Meta pixel on, so it only ever runs against a local or CI engine:
// CONSENT_FLOW_ENGINE must be a loopback address. The GoCommerce connector does not hand Klaviyo
// to the storefront yet, so the store record the page starts from is given Klaviyo here, the way a
// store with it would carry it (`plugins.klaviyo`).
const STORE = process.env.CONSENT_FLOW_STORE ?? process.env.MEMBERS_FLOW_STORE ?? 'http://127.0.0.1:4173'
const ENGINE = process.env.CONSENT_FLOW_ENGINE ?? process.env.MEMBERS_FLOW_ENGINE ?? 'http://127.0.0.1:8090'
const TOKEN = process.env.CONSENT_FLOW_TOKEN ?? process.env.MEMBERS_FLOW_TOKEN ?? 'dev-token'
const PIXEL = '1234567890'
const SHOTS = process.env.CONSENT_FLOW_SHOTS

// The banner asks on the first interaction after the app has started; a tap before that is kept
// for the app, a scroll is not, so this presses until it is there.
async function bannerAfterInteraction(page: Page, viewport: { width: number; height: number }) {
	const banner = page.getByRole('region', { name: 'Cookie consent' })
	await expect(async () => {
		await page.mouse.move(viewport.width / 2, viewport.height / 2)
		await page.mouse.down()
		await page.mouse.up()
		await page.mouse.wheel(0, 200)
		await expect(banner).toBeVisible({ timeout: 500 })
	}).toPass({ timeout: 15_000 })
	return banner
}

const local = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/.test(ENGINE)

async function pixel(enabled: boolean) {
	const res = await fetch(ENGINE + '/api/admin/plugins/meta-pixel', {
		method: 'PATCH',
		headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
		body: JSON.stringify(enabled ? { enabled, settings: { pixel_id: PIXEL } } : { enabled })
	})
	if (!res.ok) throw new Error(`meta-pixel: ${res.status} ${await res.text()}`)
}

const storeHost = new URL(STORE).host
// Every vendor a tag, pixel, Klaviyo, a font or a video would reach.
const TRACKERS =
	/facebook|fbcdn|klaviyo|google|gstatic|doubleclick|youtube|ytimg|clarity\.ms|bing\.com|hotjar|tiktok|pinimg|pinterest|snapchat|sc-static|criteo|mixpanel/
// A request to anyone but the store. A picture from elsewhere is the store's content (its image CDN,
// or the demo store's theme photos), and is allowed unless it goes to one of the vendors above: a
// pixel is a picture too.
const thirdParty = (r: Request) => {
	const url = new URL(r.url())
	if (!/^https?:$/.test(url.protocol) || url.host === storeHost) return false
	return r.resourceType() !== 'image' || TRACKERS.test(url.host)
}

// The vendors' scripts are answered here with nothing, so the test needs no network and sends
// nothing to them; the request is still seen.
async function stubVendors(page: Page) {
	await page.route(
		(url) => url.host === storeHost && url.pathname === '/',
		async (route) => {
			const res = await route.fetch()
			const page = await res.text()
			if (!page.includes('klaviyo:{active:false}')) throw new Error('the store record no longer reads klaviyo:{active:false}')
			const html = page.replace('klaviyo:{active:false}', 'klaviyo:{active:true,publicKey:"AbC123"}')
			await route.fulfill({ response: res, body: html })
		}
	)
	await page.route(/connect\.facebook\.net|static\.klaviyo\.com|klaviyo\.com|facebook\.com/, (route) =>
		route.fulfill({ status: 200, contentType: 'application/javascript', body: '' })
	)
}

test.describe('cookie consent', () => {
	test.skip(!local, 'changes the store: CONSENT_FLOW_ENGINE must be a local engine')
	// One worker: another's afterAll would switch the pixel off under this one.
	test.describe.configure({ mode: 'serial' })
	test.setTimeout(120_000)
	test.beforeAll(async () => {
		await pixel(true)
		// The storefront keeps the store record for a while; wait until it carries the pixel.
		await expect
			.poll(async () => (await (await fetch(STORE + '/')).text()).includes(`facebookPixel:{active:true,id:"${PIXEL}"}`), {
				timeout: 110_000,
				intervals: [2000]
			})
			.toBe(true)
	})
	test.afterAll(() => pixel(false))

	for (const [name, viewport] of [
		['phone', { width: 360, height: 780 }],
		['desktop', { width: 1440, height: 900 }]
	] as const) {
		test(`${name}: nothing third-party loads before Accept all`, async ({ browser }) => {
			const context = await browser.newContext({ viewport, timezoneId: 'Asia/Kolkata', locale: 'en-IN' })
			const page = await context.newPage()
			await stubVendors(page)
			const seen: string[] = []
			page.on('request', (r) => thirdParty(r) && seen.push(r.url()))
			const errors: string[] = []
			page.on('pageerror', (e) => errors.push(e.message))

			await page.goto(STORE + '/', { waitUntil: 'load' })
			// The first interaction is what starts the tags and Klaviyo on a page; it must not here.
			const banner = await bannerAfterInteraction(page, viewport)
			await page.waitForTimeout(1500)
			expect(seen, 'third-party requests before a choice').toEqual([])
			expect(await page.evaluate(() => (window as any)._klOnsite)).toBeUndefined()

			const required = banner.getByRole('button', { name: 'Required only' })
			const accept = banner.getByRole('button', { name: 'Accept all' })
			const [a, b] = [await required.boundingBox(), await accept.boundingBox()]
			// Equal prominence: the same size, side by side, and nothing cut off at 360 px.
			expect(Math.round(a!.width)).toBe(Math.round(b!.width))
			expect(Math.round(a!.height)).toBe(Math.round(b!.height))
			const box = (await banner.boundingBox())!
			expect(box.x).toBeGreaterThanOrEqual(0)
			expect(box.x + box.width).toBeLessThanOrEqual(viewport.width)
			if (SHOTS) await page.screenshot({ path: `${SHOTS}/consent-${name}.png` })

			await banner.getByRole('button', { name: 'Choose what to allow' }).click()
			await expect(banner.getByRole('switch', { name: /Marketing/ })).toBeVisible()
			// After the choices' fade-in (300 ms at most).
			if (SHOTS) await page.waitForTimeout(400).then(() => page.screenshot({ path: `${SHOTS}/consent-${name}-choose.png` }))
			expect(seen, 'third-party requests while choosing').toEqual([])

			await accept.click()
			await expect(banner).toBeHidden()
			// Allowed now: the pixel loads at once, Klaviyo on the shopper's next touch (a key, here).
			await page.keyboard.press('Shift')
			await expect.poll(() => seen.some((u) => u.includes('connect.facebook.net'))).toBe(true)
			await expect.poll(() => seen.some((u) => u.includes('static.klaviyo.com'))).toBe(true)
			expect(
				seen.filter((u) => /fonts\.(googleapis|gstatic)\.com|youtube/.test(u)),
				'fonts and video stay first-party'
			).toEqual([])
			expect(errors).toEqual([])
			await context.close()
		})
	}

	test('the store’s own header code: verification tags in the page, scripts only after Accept all', async ({ browser }) => {
		const plugin = (body: unknown) =>
			fetch(ENGINE + '/api/admin/plugins/header-scripts', {
				method: 'PATCH',
				headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
				body: JSON.stringify(body)
			})
		const VERIFY = '<meta name="google-site-verification" content="consent-flow-check" />'
		const CODE = '<script>window.__storeCode = 1</script><noscript><img src="https://www.facebook.com/tr?id=1" /></noscript>'
		expect((await plugin({ enabled: true, settings: { html: VERIFY + CODE } })).ok).toBe(true)
		try {
			// The server's HTML carries the verification tag and none of the code.
			await expect
				.poll(async () => (await (await fetch(STORE + '/')).text()).includes('consent-flow-check'), { timeout: 110_000, intervals: [2000] })
				.toBe(true)
			const html = await (await fetch(STORE + '/')).text()
			expect(html).toContain('<meta name="google-site-verification" content="consent-flow-check"')
			// The page's data carries the store's settings as an escaped string; the code itself is
			// not in the markup.
			expect(html).not.toContain('<script>window.__storeCode')
			expect(html).not.toContain('<noscript><img src="https://www.facebook.com/tr')

			const context = await browser.newContext({ viewport: { width: 360, height: 780 }, timezoneId: 'Asia/Kolkata' })
			const page = await context.newPage()
			await stubVendors(page)
			await page.goto(STORE + '/', { waitUntil: 'load' })
			const banner = await bannerAfterInteraction(page, { width: 360, height: 780 })
			expect(await page.evaluate(() => (window as any).__storeCode)).toBeUndefined()
			await banner.getByRole('button', { name: 'Accept all' }).click()
			await expect.poll(() => page.evaluate(() => (window as any).__storeCode)).toBe(1)
			await context.close()
		} finally {
			await plugin({ enabled: false })
		}
	})

	test('a refusal is remembered: the next visit loads nothing and does not ask again', async ({ browser }) => {
		const context = await browser.newContext({ viewport: { width: 360, height: 780 }, timezoneId: 'Asia/Kolkata' })
		const page = await context.newPage()
		await stubVendors(page)
		const seen: string[] = []
		page.on('request', (r) => thirdParty(r) && seen.push(r.url()))
		await page.goto(STORE + '/', { waitUntil: 'load' })
		const banner = await bannerAfterInteraction(page, { width: 360, height: 780 })
		await banner.getByRole('button', { name: 'Required only' }).click()
		await page.reload({ waitUntil: 'load' })
		await page.mouse.wheel(0, 300)
		await page.waitForTimeout(1500)
		await expect(banner).toBeHidden()
		expect(seen).toEqual([])
		await context.close()
	})
})
