import { test, expect, type Page } from '@playwright/test'

// Signing in with a phone and a code on a store that takes either an email or a phone, and keeps its
// prices for signed-in shoppers (All In One Store, 15 Dec). After the code, a shopper was asked
// "Already have an account?" with an email sign-in and a sign-up button, and signing up landed them
// somewhere else. Now: a returning shopper is straight back on the page they came from, and a new
// one is asked for their name once (email optional), then sent back.
//
// No SMS goes anywhere. The engine sends codes only through a real SMS provider, so the three code
// calls are answered here; what they answer with is a real session from the engine, so the prices,
// the profile save and the refresh after are all the engine's own.
const STORE = process.env.MEMBERS_FLOW_STORE ?? 'http://127.0.0.1:4173'
const ENGINE = process.env.MEMBERS_FLOW_ENGINE ?? 'http://127.0.0.1:8090'
const TOKEN = process.env.MEMBERS_FLOW_TOKEN ?? 'dev-token'
const SLUG = 'phone-flow-mug'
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

// A real account and its session, as the engine answers a sign-in.
async function account(name: string) {
	const res = await fetch(`${ENGINE}/x/identity/register`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ email: `phone-flow-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`, password: 'phone-flow-pass1', name })
	})
	if (!res.ok) throw new Error(`register: ${res.status} ${await res.text()}`)
	return (await res.json()) as { data: { token: string; record: { name: string } } }
}

// The code calls, answered as the engine would for a phone with (`auth`) or without an account.
async function answerCodes(page: Page, signIn: { auth?: unknown; newAccount?: unknown }) {
	const seen: string[] = []
	await page.route('**/x/identity/otp', (r) => r.fulfill({ status: 202, json: { data: { expires_in_minutes: 10, code_length: 6 } } }))
	await page.route('**/x/identity/otp/verify', (r) => {
		seen.push('verify')
		if (signIn.auth) return r.fulfill({ json: signIn.auth })
		const askIfNew = r.request().postDataJSON()?.ask_if_new === true
		return r.fulfill({ json: askIfNew ? { data: { new_phone: true, phone_token: 'proof' } } : signIn.newAccount })
	})
	await page.route('**/x/identity/otp/new-account', (r) => {
		seen.push('new-account')
		return r.fulfill({ json: signIn.newAccount })
	})
	return seen
}

const signInPrompt = (page: Page) => page.locator('a:visible', { hasText: 'Sign in to see prices' })

async function expectPriced(page: Page) {
	await expect(signInPrompt(page)).toHaveCount(0)
	await expect(page.locator('main')).toContainText(/\$\s?21(\.00)?\b/)
}

// From the product, as a guest, to the code step.
async function phoneAndCode(page: Page) {
	await page.goto(`${STORE}/products/${SLUG}`)
	await signInPrompt(page).first().click()
	await page.waitForURL(/\/sign-in/)
	await page.getByRole('button', { name: /^Sign in$/ }).click()
	await page.locator('input[type=tel]:visible').fill('9000012345')
	await page.getByRole('button', { name: 'Send code' }).click()
	await expect(page.getByRole('heading', { name: 'Check your phone' })).toBeVisible()
	await page.keyboard.type('654321')
}

test.describe('phone and code sign-in', () => {
	test.skip(!local, 'changes the store it runs against: only a local or CI engine')
	test.use({ viewport: { width: 360, height: 780 }, hasTouch: true, isMobile: true })
	test.describe.configure({ mode: 'serial', timeout: 120_000 })

	test.beforeAll(async () => {
		test.setTimeout(120_000)
		await admin('PATCH', '/api/admin/plugins/sign-in-to-shop', { enabled: true, settings: { show_products: true } })
		await admin('PATCH', '/api/admin/plugins/identity', { enabled: true, settings: { login_method: 'email_or_phone' } })
		if ((await fetch(`${ENGINE}/api/products/slug/${SLUG}`)).status === 404)
			await admin('POST', '/api/admin/products', {
				slug: SLUG,
				title: 'Phone flow mug',
				status: 'active',
				description: 'Sold only to signed-in shoppers.',
				sku: 'PHONE-FLOW-MUG',
				price_minor: 2100,
				stock: 500
			})
		// The storefront keeps the store record a minute: wait until it shows its sign-in page.
		for (let i = 0; i < 45; i++) {
			if ((await fetch(`${STORE}/sign-in`, { redirect: 'manual' })).status === 200) return
			await new Promise((r) => setTimeout(r, 2000))
		}
		throw new Error('the storefront never showed its sign-in page: is members-only prices on?')
	})

	test('a returning shopper is straight back on the product, priced, with nothing more to fill in', async ({ page }) => {
		const auth = await account('Returning Shopper')
		const seen = await answerCodes(page, { auth })
		await phoneAndCode(page)
		await page.waitForURL((u) => u.pathname === `/products/${SLUG}`, { timeout: 20_000 })
		// The address changes before the product is drawn, and the sign-in screen still showing then has
		// no email field either, so a check made at that moment passed whatever came next. Wait for the
		// product itself, then look for anything asked of the shopper: an open dialog, the profile step,
		// or an email field on the page. Not the footer's: the newsletter box sits there on every page,
		// already filled with the shopper's own address.
		await expect(page.getByRole('heading', { level: 1, name: 'Phone flow mug' })).toBeVisible()
		await expect(page.getByRole('dialog')).toHaveCount(0)
		await expect(page.getByRole('heading', { name: /complete your profile/i })).toHaveCount(0)
		await expect(page.locator('main input[type=email]:visible')).toHaveCount(0)
		await expect(page.getByRole('button', { name: /sign up|create account|new here/i })).toHaveCount(0)
		await expectPriced(page)
		await page.reload()
		await expectPriced(page)
		expect(seen).toEqual(['verify'])
	})

	test('a new shopper gives their name once, email optional, and is back on the product, priced', async ({ page }) => {
		const fresh = await account('')
		const seen = await answerCodes(page, { newAccount: fresh })
		await phoneAndCode(page)

		// One short step, and nothing about another account or a password.
		await expect(page.getByRole('heading', { name: /complete your profile/i })).toBeVisible()
		await expect(page.getByText(/already have an account/i)).toHaveCount(0)
		await expect(page.locator('input[type=password]:visible')).toHaveCount(0)
		await page.getByLabel(/full name/i).fill('Asha Verma')
		await page.getByRole('button', { name: /^continue$/i }).click()

		await page.waitForURL((u) => u.pathname === `/products/${SLUG}`, { timeout: 20_000 })
		await expectPriced(page)
		await page.reload()
		await expectPriced(page)

		// The name is on the account, and the account is the one the code opened.
		const me = await fetch(`${ENGINE}/x/identity/me`, { headers: { Authorization: `Bearer ${fresh.data.token}` } })
		expect((await me.json()).data.name).toBe('Asha Verma')
		expect(seen).toContain('new-account')
	})
})
