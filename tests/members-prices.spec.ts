import { test, expect, type Page } from '@playwright/test'

// The whole members-only-prices sale (GoCommerce D449) on a phone, against a real engine: a guest sees
// no price, signs in, sees prices, adds to the bag, types quantities on the bag page, and reaches the
// payment step. Every fix to this flow (#505, #507, #509) was checked by hand and the next change broke
// something next to it, because nothing walked it end to end. `bun run test:members-flow` runs this,
// and CI runs it on every pull request that touches sign-in, prices, the bag or checkout.
//
// It changes the store it is pointed at (switches, a product, a shopper), so it only ever runs against
// a local or CI engine: MEMBERS_FLOW_ENGINE must be a loopback address.
const STORE = process.env.MEMBERS_FLOW_STORE ?? 'http://127.0.0.1:4190'
const ENGINE = process.env.MEMBERS_FLOW_ENGINE ?? 'http://127.0.0.1:8090'
const TOKEN = process.env.MEMBERS_FLOW_TOKEN ?? 'dev-token'
const SLUG = 'members-flow-mug'
// A new shopper each run, so the bag starts empty.
const EMAIL = `members-flow-${Date.now()}@example.com`
const PASSWORD = 'members-flow-pass1'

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

// A guest's price slot and the shopper's, told apart by what is on the page.
const signInPrompt = (page: Page) => page.locator('a:visible', { hasText: 'Sign in to see prices' })
const addToBag = (page: Page) => page.getByRole('button', { name: /add to bag/i }).first()
const bagButton = (page: Page) => page.getByTestId('cart-icon').locator('visible=true').first()

async function expectPriced(page: Page) {
	await expect(signInPrompt(page)).toHaveCount(0)
	await expect(page.locator('main')).toContainText(/\$\s?14(\.00)?\b/)
	await expect(addToBag(page)).toBeVisible()
}

test.describe('members-only prices, on a phone', () => {
	test.skip(!local, 'changes the store it runs against: only a local or CI engine')
	test.use({ viewport: { width: 360, height: 780 }, hasTouch: true, isMobile: true })
	test.describe.configure({ mode: 'serial', timeout: 120_000 })

	test.beforeAll(async () => {
		await admin('PATCH', '/api/admin/plugins/sign-in-to-shop', { enabled: true, settings: { show_products: true } })
		await admin('PATCH', '/api/admin/plugins/identity', { enabled: true, settings: { login_method: 'email_or_phone' } })
		const existing = await fetch(`${ENGINE}/api/products/slug/${SLUG}`)
		if (existing.status === 404)
			await admin('POST', '/api/admin/products', {
				slug: SLUG,
				title: 'Members flow mug',
				status: 'active',
				description: 'Sold only to signed-in shoppers.',
				sku: 'MEMBERS-FLOW-MUG',
				price_minor: 1400,
				stock: 500
			})
		const made = await fetch(`${ENGINE}/x/identity/register`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ email: EMAIL, password: PASSWORD, name: 'Members Flow' })
		})
		if (!made.ok && made.status !== 409 && made.status !== 422) throw new Error(`register: ${made.status} ${await made.text()}`)
		// The storefront keeps the store record a minute: until it sees the switch, /sign-in sends a guest
		// straight back. Wait for the sign-in page itself.
		for (let i = 0; i < 45; i++) {
			const res = await fetch(`${STORE}/sign-in`, { redirect: 'manual' })
			if (res.status === 200) return
			await new Promise((r) => setTimeout(r, 2000))
		}
		throw new Error('the storefront never showed its sign-in page: is members-only prices on?')
	})

	test('browse, sign in, add to the bag, set quantities and reach payment', async ({ page, context }) => {
		// Script errors fail the run; so does any refused request but the expected ones: the bag is not
		// tied to an unconfirmed address (GoCommerce D66, the connector shrugs it off), and modules and
		// switches this store has off (order files, WhatsApp consent, store credit) answer 404. A failed load is checked here, by URL, not by its console line.
		const errors: string[] = []
		page.on('pageerror', (e) => errors.push(e.message))
		page.on('console', (m) => {
			if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(m.text())
		})
		const expected = [/POST .*\/x\/identity\/me\/carts$/, /GET .*\/x\/identity\/me$/, /\/x\/(order-files|notify-whatsapp)\//, /GET .*\/x\/identity\/me\/store-credit$/]
		page.on('response', (r) => {
			const line = `${r.request().method()} ${r.url()}`
			if (r.status() >= 400 && !expected.some((re) => re.test(line))) errors.push(`${r.status()} ${line}`)
		})

		// A guest: the product, no price, the prompt.
		await page.goto(`${STORE}/products/${SLUG}`)
		await expect(signInPrompt(page).first()).toBeVisible()
		await expect(page.locator('main')).not.toContainText(/\$\s?14\b/)

		// Sign in from the prompt, by email, and come back to the product.
		await signInPrompt(page).first().click()
		await page.waitForURL(/\/sign-in/)
		await page.getByRole('button', { name: /^Sign in$/ }).click()
		await page.getByRole('button', { name: 'Email' }).click()
		await page.locator('input[type=email]:visible').fill(EMAIL)
		await page.locator('input[type=password]:visible').fill(PASSWORD)
		await page.locator('form button[type=submit]:visible').first().click()
		await page.waitForURL((u) => u.pathname === `/products/${SLUG}`, { timeout: 20_000 })

		// The first load after signing in shows the price, and so does a hard refresh.
		await expectPriced(page)
		await page.reload()
		await expectPriced(page)

		// Into the bag: the badge counts it.
		await addToBag(page).click()
		await expect(bagButton(page)).toHaveAttribute('aria-label', 'Cart, 1 items')
		await expect(bagButton(page)).toContainText('1')

		// The slide-out bag: + and −, each reaching the badge.
		const drawerQty = page.getByRole('textbox', { name: /Quantity of Members flow mug/ }).locator('visible=true').first()
		await expect(drawerQty).toHaveValue('1')
		await page.getByRole('button', { name: /Increase quantity of Members flow mug/ }).locator('visible=true').first().click()
		await expect(drawerQty).toHaveValue('2')
		await expect(bagButton(page)).toHaveAttribute('aria-label', 'Cart, 2 items')
		await page.getByRole('button', { name: /Decrease quantity of Members flow mug/ }).locator('visible=true').first().click()
		await expect(drawerQty).toHaveValue('1')
		await expect(bagButton(page)).toHaveAttribute('aria-label', 'Cart, 1 items')

		// The bag page (checkout's header, no bag icon): the Qty picker, then "More…" and a typed quantity.
		await page.goto(`${STORE}/cart`)
		const picker = page.getByRole('combobox', { name: /Quantity of Members flow mug/ }).first()
		await picker.selectOption('3')
		await expect(picker).toHaveValue('3')
		await expect(page.locator('main')).toContainText(/\$\s?42(\.00)?\b/)
		await picker.selectOption('more')
		const typed = page.getByRole('textbox', { name: /Quantity of Members flow mug/ }).first()
		await typed.fill('5')
		await typed.press('Enter')
		await expect(picker).toHaveValue('5')
		await expect(page.locator('main')).toContainText(/\$\s?70(\.00)?\b/)

		// Going back keeps the shopper signed in and the price on show.
		await page.goBack()
		await expect(page).toHaveURL(new RegExp(`/products/${SLUG}`))
		await expectPriced(page)

		// A fresh tab on the product, as the app opens after a restart: the stored session, no client hop.
		const fresh = await context.newPage()
		await fresh.goto(`${STORE}/products/${SLUG}`)
		await expectPriced(fresh)
		await expect(bagButton(fresh)).toContainText('5')
		await fresh.close()

		// Checkout as far as the payment step, never paying.
		await page.goto(`${STORE}/cart`)
		await page.getByRole('button', { name: /Proceed to shipping/ }).locator('visible=true').first().click()
		await page.waitForURL(/\/checkout\/address/, { timeout: 20_000 })
		await expect(page.locator('body')).not.toContainText('Sign in to see prices')
		await page.getByRole('button', { name: 'Add new address' }).click()
		const form = page.getByRole('dialog')
		await form.getByPlaceholder('First name').fill('Members')
		await form.getByPlaceholder('Last name').fill('Flow')
		await form.getByPlaceholder('+1234567890').fill('+12025550123')
		await form.getByPlaceholder('Street address').fill('1 Test Street')
		await form.getByPlaceholder('City').fill('Springfield')
		await form.getByPlaceholder('State').fill('IL')
		await form.getByRole('textbox', { name: /ZIP|PIN|Postal/i }).fill('62701')
		await form.getByRole('button', { name: 'Save address' }).click()
		await page.getByRole('dialog').getByRole('button', { name: 'Select' }).first().click()
		await page.getByRole('button', { name: /Continue to payment/ }).click()
		await page.waitForURL(/\/checkout\/payment/, { timeout: 20_000 })
		await expect(page.getByText('Select payment method')).toBeVisible()
		await expect(page.locator('main')).toContainText(/Total\s*\$\s?70\b/)

		expect(errors, 'console and page errors').toEqual([])
	})
})
