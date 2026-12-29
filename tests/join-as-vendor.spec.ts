import { test, expect, type Page } from '@playwright/test'

// A seller applies to sell on the store, against a real engine (GoCommerce POST /api/vendors/applications):
// the page is there only while the marketplace plugin is on, an application lands pending on the owner's
// Vendors screen, and a refusal reads in words beside the field it is about. Phone first, at 360 and 390 px,
// then 1440, and once with reduced motion.
//
// It switches the store's marketplace plugin and adds vendors, so it only ever runs against a local engine:
// JOIN_VENDOR_ENGINE must be a loopback address. Build the storefront with PUBLIC_GOCOMMERCE_API_URL pointing
// at that engine and serve it at JOIN_VENDOR_STORE. The engine takes five applications an hour from one
// address, and this sends five: restart it to run the spec again within the hour.
const STORE = process.env.JOIN_VENDOR_STORE ?? 'http://127.0.0.1:4173'
const ENGINE = process.env.JOIN_VENDOR_ENGINE ?? 'http://127.0.0.1:8090'
const TOKEN = process.env.JOIN_VENDOR_TOKEN ?? 'dev-token'
const local = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/.test(ENGINE)
const PATH = '/auth/join-as-vendor'

async function admin(method: string, path: string, body?: unknown) {
	const res = await fetch(ENGINE + path, {
		method,
		headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
		body: body === undefined ? undefined : JSON.stringify(body)
	})
	if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${await res.text()}`)
	return res.json()
}

const marketplace = (enabled: boolean) => admin('PATCH', '/api/admin/plugins/marketplace', { enabled })

// The connector remembers a store's plugins for a minute, and the store record on top of them, so a
// switch is waited for, not assumed.
async function pageStatus(page: Page) {
	const res = await page.goto(STORE + PATH)
	return res?.status()
}

async function pending(name: string) {
	const out = await admin('GET', `/api/admin/vendors?status=pending&q=${encodeURIComponent(name)}`)
	return (out.data as { name: string; email: string; phone: string; about: string; status: string; metadata: Record<string, unknown> }[]).find(
		(v) => v.name === name
	)
}

function watch(page: Page) {
	const problems: string[] = []
	page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`))
	page.on('response', (r) => {
		if (r.status() >= 400) problems.push(`${r.status()} ${r.request().method()} ${r.url()}`)
	})
	page.on('console', (m) => {
		if (m.type() === 'error') problems.push(`console: ${m.text()}`)
	})
	return problems
}

async function noOverflow(page: Page) {
	const [scroll, client] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth])
	expect(scroll, 'nothing sticks out sideways').toBeLessThanOrEqual(client)
}

async function ready(page: Page) {
	// The early-tap guard: the fields stay off until the page has woken up.
	await expect(page.locator('fieldset[data-early-tap]')).toBeEnabled()
}

async function fill(page: Page, f: { contact: string; business: string; email: string; phone: string; about?: string }) {
	await page.locator('#join-contact').fill(f.contact)
	await page.locator('#join-business').fill(f.business)
	await page.locator('#join-email').fill(f.email)
	await page.locator('#join-phone').fill(f.phone)
	if (f.about) await page.locator('#join-about').fill(f.about)
}

test.describe.configure({ mode: 'serial' })

test.describe('join as a vendor', () => {
	test.skip(!local, 'changes the store it is pointed at, so it runs only against a local engine')
	test.setTimeout(240_000)

	test('is a 404 while the marketplace is off', async ({ page }) => {
		await marketplace(false)
		await expect.poll(() => pageStatus(page), { timeout: 150_000, intervals: [3_000] }).toBe(404)
	})

	for (const width of [360, 390, 1440]) {
		test(`a seller applies and waits for approval, at ${width} px`, async ({ page }) => {
			await marketplace(true)
			await page.setViewportSize({ width, height: width < 800 ? 780 : 900 })
			await expect.poll(() => pageStatus(page), { timeout: 150_000, intervals: [3_000] }).toBe(200)
			// Watched from a fresh load: the 404s while the switch was waited for are not this page's.
			const problems = watch(page)
			await page.reload()
			await ready(page)
			await expect(page.getByRole('heading', { level: 1 })).toContainText('Sell on')
			await expect(page.locator('input[type="password"]')).toHaveCount(0)
			await noOverflow(page)

			// Pressing Send on an empty form says what is missing, beside each field.
			await page.getByRole('button', { name: 'Send application' }).click()
			await expect(page.getByText('Enter your name').first()).toBeVisible()
			await expect(page.getByText('Enter a phone number').first()).toBeVisible()
			await noOverflow(page)
			await page.screenshot({ path: `test-results/join-as-vendor-errors-${width}.png`, fullPage: true })

			const business = `Harbour Pottery ${width} ${Date.now()}`
			await fill(page, {
				contact: 'Asha Rao',
				business,
				email: 'asha@harbour.example',
				phone: '+91 98765 43210',
				about: 'Hand-thrown pottery'
			})
			await page.screenshot({ path: `test-results/join-as-vendor-filled-${width}.png`, fullPage: true })
			await page.getByRole('button', { name: 'Send application' }).click()
			await expect(page.getByRole('heading', { name: 'Application sent' })).toBeVisible()
			await expect(page.getByRole('status')).toContainText('asha@harbour.example')
			await noOverflow(page)
			await page.screenshot({ path: `test-results/join-as-vendor-sent-${width}.png`, fullPage: true })

			// The owner has it, pending, with what the seller wrote.
			const v = await pending(business)
			expect(v, 'the application is on the owner’s pending list').toBeTruthy()
			expect(v!.status).toBe('pending')
			expect(v!.email).toBe('asha@harbour.example')
			expect(v!.phone).toBe('+91 98765 43210')
			expect(v!.about).toBe('Hand-thrown pottery')
			expect(v!.metadata?.contact_name).toBe('Asha Rao')

			expect(problems).toEqual([])
		})
	}

	test('a refusal from the store reads plainly beside its field', async ({ page }) => {
		await marketplace(true)
		await page.setViewportSize({ width: 360, height: 780 })
		await expect.poll(() => pageStatus(page), { timeout: 150_000, intervals: [3_000] }).toBe(200)
		await ready(page)
		const business = `Twice Pottery ${Date.now()}`
		await admin('POST', '/api/admin/vendors', { name: business })

		await fill(page, { contact: 'Asha Rao', business, email: 'asha@harbour.example', phone: '9876543210' })
		await page.getByRole('button', { name: 'Send application' }).click()
		const error = page.locator('#join-business-error')
		await expect(error).toContainText('already applied or sells here')
		// What was typed is still there, to fix and send again.
		await expect(page.locator('#join-email')).toHaveValue('asha@harbour.example')
		await page.screenshot({ path: 'test-results/join-as-vendor-refused-360.png', fullPage: true })
	})

	test('with reduced motion the feedback stays', async ({ browser }) => {
		await marketplace(true)
		const context = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 780 } })
		const page = await context.newPage()
		await expect.poll(() => pageStatus(page), { timeout: 150_000, intervals: [3_000] }).toBe(200)
		await ready(page)
		await page.getByRole('button', { name: 'Send application' }).click()
		await expect(page.getByText('Enter your name').first()).toBeVisible()
		const business = `Calm Pottery ${Date.now()}`
		await fill(page, { contact: 'Asha Rao', business, email: 'asha@harbour.example', phone: '9876543210' })
		await page.getByRole('button', { name: 'Send application' }).click()
		await expect(page.getByRole('heading', { name: 'Application sent' })).toBeVisible()
		expect(await pending(business)).toBeTruthy()
		await context.close()
	})
})
