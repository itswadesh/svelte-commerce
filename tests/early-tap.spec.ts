import { test, expect, type Browser } from '@playwright/test'

// A form the server draws, whose only submit handler is the page's script, is a native GET until
// that script runs: a tap on a slow phone put what was typed (a password, a phone number, an
// address) in the address bar, the history and the server's logs. Each of these forms now submits
// by POST and keeps its fields off until the page is ready. With scripts off, the page is exactly
// what a shopper sees before it wakes up.
//
// Needs a local engine and this app served against it, as the members flow does
// (MEMBERS_FLOW_STORE, MEMBERS_FLOW_ENGINE). The account pages need a signed-in shopper, so it
// registers one on the engine: never point it at a live store.
const STORE = process.env.MEMBERS_FLOW_STORE ?? 'http://127.0.0.1:4173'
const ENGINE = process.env.MEMBERS_FLOW_ENGINE ?? 'http://127.0.0.1:8090'
const local = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/.test(ENGINE)

// The page, and the form on it (by a field it holds) the guard is on.
const guest = [
	{ path: '/auth/signup/store/details', field: 'input[name="password"]' },
	{ path: '/order-tracking', field: 'input[autocomplete="email"]' },
	// The default home page's newsletter sign-up.
	{ path: '/', field: '#ed-news-email' }
]
const signedIn = [
	{ path: '/my/profile', field: 'input[type="email"]' },
	{ path: '/profile', field: 'input[type="tel"]' },
	{ path: '/my/addresses/new', field: 'input[type="email"]' }
]

async function session(browser: Browser, javaScriptEnabled: boolean) {
	const res = await fetch(`${ENGINE}/x/identity/register`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ email: `early-tap-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`, password: 'early-tap-pass1', name: 'Early Tap' })
	})
	if (!res.ok) throw new Error(`register: ${res.status} ${await res.text()}`)
	const { data } = (await res.json()) as { data: { token: string } }
	const context = await browser.newContext({ javaScriptEnabled, viewport: { width: 360, height: 780 } })
	const set = await context.request.post(`${STORE}/x/session`, { data: { token: data.token }, headers: { origin: STORE } })
	expect(set.ok()).toBe(true)
	return context
}

test.describe('forms tapped before the page loads', () => {
	test.skip(!local, 'MEMBERS_FLOW_ENGINE must be a loopback engine')

	for (const signed of [false, true]) {
		const pages = signed ? signedIn : guest
		test(`${signed ? 'account' : 'guest'} forms post, and wait for the page`, async ({ browser }) => {
			test.setTimeout(120_000)
			const before = signed ? await session(browser, false) : await browser.newContext({ javaScriptEnabled: false, viewport: { width: 360, height: 780 } })
			const after = signed ? await session(browser, true) : await browser.newContext({ viewport: { width: 360, height: 780 } })
			// The store's second sign-up step sends anyone who skipped the first (no email kept) back to it.
			await after.addInitScript(() => sessionStorage.setItem('signup_email', 'early-tap@example.com'))
			for (const { path, field } of pages) {
				const cold = await before.newPage()
				await cold.goto(STORE + path)
				expect(new URL(cold.url()).pathname, path).toBe(path)
				const form = cold.locator('form', { has: cold.locator(field) })
				await expect(form, path).toHaveAttribute('method', 'post')
				await expect(form.locator('fieldset').first(), path).toHaveAttribute('disabled', '')
				await expect(cold.locator(field), path).toBeDisabled()
				await cold.close()

				const warm = await after.newPage()
				await warm.goto(STORE + path)
				await expect(warm.locator(field), `${path} once loaded`).toBeEnabled({ timeout: 20_000 })
				await warm.close()
			}
			await before.close()
			await after.close()
		})
	}
})
