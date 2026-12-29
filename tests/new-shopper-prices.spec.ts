import { test, expect, type Page } from '@playwright/test'

// A brand-new shopper of a store that keeps its prices for signed-in shoppers (GoCommerce D449), end to
// end against a real engine: they open an account on the storefront's own sign-up page, by email or by
// phone and code, and every listing (the home page, a category, search, all products) then shows them
// prices, after signing out and back in too, and when they come back a minute later and tap around.
// That last one is the one that broke: a newly registered shopper saw "Sign in to see prices" on every
// card while signed in (26 Dec), because the storefront asked whether to send their
// session from a store record it was reading again, and answered no.
//
// It changes the store it is pointed at, so it only runs against a local or CI engine.
const STORE = process.env.MEMBERS_FLOW_STORE ?? 'http://127.0.0.1:4173'
const ENGINE = process.env.MEMBERS_FLOW_ENGINE ?? 'http://127.0.0.1:8090'
const TOKEN = process.env.MEMBERS_FLOW_TOKEN ?? 'dev-token'
const SLUG = 'new-shopper-mug'
const CATEGORY = 'new-shopper-cups'
const TITLE = 'New shopper mug'
const LISTINGS = ['/', '/products', `/categories/${CATEGORY}`, '/search?q=new%20shopper%20mug']
// Meets the sign-up page's rules: upper and lower case, a digit and a special character.
const PASSWORD = 'New-shopper-pass1'
// The store's Android app is this storefront in a WebView that adds ShopNxApp to its user agent, and
// the storefront serves it without a service worker; the shopper who reported this used the app.
const APP_UA =
	'Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36 ShopNxApp'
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

const prompt = (page: Page) => page.locator(':visible', { hasText: /^Sign in to see prices$/ })

// The home page draws whatever shelves the store set up, so only the listings that must hold the mug
// look for it; on every page the sign-in line must be gone, and where the mug is, its price is there.
async function expectPricedListing(page: Page, path: string) {
	await page.goto(STORE + path)
	await expect(page.locator('main'), path).toBeVisible()
	await expect(prompt(page), `${path}: a signed-in shopper is asked to sign in`).toHaveCount(0)
	if (path !== '/') {
		await expect(page.locator('main').getByText(TITLE).first(), path).toBeVisible()
		await expect(page.locator('main'), path).toContainText(/\$\s?16(\.00)?\b/)
	}
}

async function expectEveryListingPriced(page: Page) {
	for (const path of LISTINGS) {
		await expectPricedListing(page, path)
		await page.reload()
		await expect(prompt(page), `${path}, refreshed`).toHaveCount(0)
	}
}

// The storefront's own sign-up page, as a shopper fills it in. It signs the new account in.
async function signUp(page: Page, email: string) {
	await page.goto(`${STORE}/auth/signup`)
	// The sign-up form, not the footer's newsletter box, which also asks for an email.
	const signup = page.locator('form').filter({ has: page.locator('input[name=confirmPassword]') })
	await signup.locator('input[name=firstName]').fill('New')
	await signup.locator('input[name=lastName]').fill('Shopper')
	await signup.locator('input[name=email]').fill(email)
	await signup.locator('input[name=password]').fill(PASSWORD)
	await signup.locator('input[name=confirmPassword]').fill(PASSWORD)
	await signup.locator('button[type=submit]').click()
	await page.waitForURL(/\/auth\/signup\/success/, { timeout: 20_000 })
}

// A new number signs up with its code, as the store's shoppers do. No SMS goes anywhere: the code calls
// are answered here with a real session the engine made for the account.
async function signUpByPhone(page: Page, phone: string) {
	const res = await fetch(`${ENGINE}/x/identity/register`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ email: `new-phone-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`, password: PASSWORD, name: '' })
	})
	if (!res.ok) throw new Error(`register: ${res.status} ${await res.text()}`)
	const fresh = await res.json()
	await page.route('**/x/identity/otp', (r) => r.fulfill({ status: 202, json: { data: { expires_in_minutes: 10, code_length: 6 } } }))
	await page.route('**/x/identity/otp/verify', (r) =>
		r.fulfill({ json: r.request().postDataJSON()?.ask_if_new === true ? { data: { new_phone: true, phone_token: 'proof' } } : fresh })
	)
	await page.route('**/x/identity/otp/new-account', (r) => r.fulfill({ json: fresh }))

	await page.goto(`${STORE}/sign-in?next=/products`)
	await page.getByRole('button', { name: /^Sign in$/ }).click()
	await page.locator('input[type=tel]:visible').fill(phone)
	await page.getByRole('button', { name: 'Send code' }).click()
	await expect(page.getByRole('heading', { name: 'Check your phone' })).toBeVisible()
	await page.keyboard.type('654321')
	await expect(page.getByRole('heading', { name: /complete your profile/i })).toBeVisible()
	await page.getByLabel(/full name/i).fill('Asha Verma')
	await page.getByRole('button', { name: /^continue$/i }).click()
	await page.waitForURL((u) => !u.pathname.startsWith('/sign-in'), { timeout: 20_000 })
}

// A tap on a link, as a shopper moves around: the page is drawn from data the server sends for it,
// not rendered afresh, so it takes the road a reload does not.
async function tapTo(page: Page, path: string) {
	await page.evaluate((href) => {
		const a = document.createElement('a')
		a.href = href
		a.dataset.tap = ''
		a.textContent = 'go'
		// First in the body, not last: a theme with the phone bottom bar on (Market Day) keeps the page's own
		// content clear of it, but a link added after everything else sits under the fixed bar.
		document.body.prepend(a)
	}, path)
	await page.locator('a[data-tap]').first().click()
	await page.waitForURL((u) => u.pathname === path, { timeout: 20_000 })
}

for (const [who, userAgent] of [
	['phone browser', undefined],
	['Android app', APP_UA]
] as const)
	test.describe(`a newly registered shopper sees prices on every listing, ${who}`, () => {
		test.skip(!local, 'changes the store it runs against: only a local or CI engine')
		test.use({ viewport: { width: 360, height: 780 }, hasTouch: true, isMobile: true, ...(userAgent ? { userAgent } : {}) })
		test.describe.configure({ mode: 'serial', timeout: 120_000 })

		test.beforeAll(async () => {
			test.setTimeout(120_000)
			await admin('PATCH', '/api/admin/plugins/sign-in-to-shop', { enabled: true, settings: { show_products: true, close_signups: false } })
			await admin('PATCH', '/api/admin/plugins/identity', { enabled: true, settings: { login_method: 'email_or_phone' } })
			if ((await fetch(`${ENGINE}/api/products/slug/${SLUG}`)).status === 404)
				await admin('POST', '/api/admin/products', {
					slug: SLUG,
					title: TITLE,
					status: 'active',
					description: 'For a shopper who has just joined.',
					sku: 'NEW-SHOPPER-MUG',
					price_minor: 1600,
					stock: 500
				})
			// Both describes set up at once, each in its own worker: on a fresh store one makes the category
			// and the other is answered 409, with no category in the body, so it reads the one just made.
			const findCat = async () => (await (await fetch(`${ENGINE}/api/categories/${CATEGORY}`)).json().catch(() => null))?.data?.id
			let catId = await findCat()
			if (!catId) {
				const made = await admin('POST', '/api/admin/categories', { slug: CATEGORY, title: 'New shopper cups' })
				catId = made.status === 409 ? await findCat() : (await made.json()).data.id
			}
			expect(catId, `the ${CATEGORY} category`).toBeTruthy()
			const mug = (await (await fetch(`${ENGINE}/api/products/slug/${SLUG}`)).json()).data
			if (mug.category_id !== catId) await admin('PATCH', `/api/admin/products/${mug.id}`, { category_id: catId })
			for (let i = 0; i < 45; i++) {
				if ((await fetch(`${STORE}/sign-in`, { redirect: 'manual' })).status === 200) return
				await new Promise((r) => setTimeout(r, 2000))
			}
			throw new Error('the storefront never showed its sign-in page: is members-only prices on?')
		})

		test('sign up by email, then every listing, then sign out and back in', async ({ page, context }) => {
			const email = `new-shopper-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`

			// A guest first: the listing keeps the price back.
			await page.goto(`${STORE}/products`)
			await expect(page.locator('main').getByText(TITLE).first()).toBeVisible()
			await expect(page.locator('main')).not.toContainText(/\$\s?16\b/)

			// The storefront's own sign-up page, as a shopper fills it.
			await signUp(page, email)

			await expectEveryListingPriced(page)

			// Signed out and back in with the new account, in a fresh browser: the same.
			await context.clearCookies()
			await page.evaluate(() => localStorage.clear())
			await page.goto(`${STORE}/sign-in?next=/products`)
			await page.getByRole('button', { name: /^Sign in$/ }).click()
			await page.getByRole('button', { name: 'Email' }).click()
			await page.locator('input[type=email]:visible').fill(email)
			await page.locator('input[type=password]:visible').fill(PASSWORD)
			await page.locator('form button[type=submit]:visible').first().click()
			await page.waitForURL((u) => !u.pathname.startsWith('/sign-in'), { timeout: 20_000 })

			await expectEveryListingPriced(page)
		})

		// The store takes a phone or an email, and a new number opens its account from the code.
		test('sign up by phone and code, then every listing', async ({ page }) => {
			await signUpByPhone(page, userAgent ? '9000012398' : '9000012399')

			await expectEveryListingPriced(page)
		})

		// The storefront keeps the store's record a minute. A shopper who came back after that and tapped
		// through to the home page, or to a product, was shown "Sign in to see prices" on every card while
		// signed in: the read that asks whether to send their session found the record being read again.
		test('signed up by phone, back after a minute, a tap to the home page and to a product still shows prices', async ({ page }) => {
			test.setTimeout(180_000)
			await signUpByPhone(page, userAgent ? '9000012396' : '9000012397')
			await page.goto(`${STORE}/products/${SLUG}`)
			await expect(page.locator('main')).toContainText(/\$\s?16(\.00)?\b/)
			await page.waitForTimeout(65_000)

			await tapTo(page, '/')
			await expect(page.locator('main').getByText(TITLE).first()).toBeVisible()
			await expect(prompt(page), 'the home page after a minute away').toHaveCount(0)
			await expect(page.locator('main')).toContainText(/\$\s?16(\.00)?\b/)

			await page.waitForTimeout(65_000)
			await tapTo(page, `/products/${SLUG}`)
			await expect(prompt(page), 'a product after a minute away').toHaveCount(0)
			await expect(page.locator('main')).toContainText(/\$\s?16(\.00)?\b/)
		})
	})
