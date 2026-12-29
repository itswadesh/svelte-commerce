import { readFileSync } from 'node:fs'
import { test, expect, type Page } from '@playwright/test'

// The signed-in shopper's session token is out of reach of every script on the page: the storefront's
// proxy keeps it in an HttpOnly cookie (src/lib/server/shopper-session.ts), the page keeps only the
// `me` cookie, which names the shopper, and an older sign-in's token in localStorage is moved into the
// cookie on the next load. Run with the members flow (`bun run test:members-flow`), against a local
// engine only: it registers shoppers.

const STORE = process.env.MEMBERS_FLOW_STORE ?? 'http://127.0.0.1:4173'
const ENGINE = process.env.MEMBERS_FLOW_ENGINE ?? 'http://127.0.0.1:8090'
const TOKEN = process.env.MEMBERS_FLOW_TOKEN ?? 'dev-token'
const PASSWORD = 'session-flow-pass1'
const local = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/.test(ENGINE)
// The connector learned to do without the token in 0.122.0; with an older one the page keeps it, as before.
const connectorVersion = JSON.parse(readFileSync('node_modules/@misiki/gocommerce-connector/package.json', 'utf8')).version as string
const [major, minor] = connectorVersion.split('.').map(Number)
const keepsNoToken = major > 0 || minor >= 122

async function account() {
	const email = `session-flow-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`
	const res = await fetch(`${ENGINE}/x/identity/register`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ email, password: PASSWORD, name: 'Session Flow' })
	})
	if (!res.ok) throw new Error(`register: ${res.status} ${await res.text()}`)
	return { email, token: ((await res.json()) as { data: { token: string } }).data.token }
}

// Everything a script on the page can read.
const readable = (page: Page) =>
	page.evaluate(() => ({ cookie: document.cookie, storage: JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }) }))

const engineKnows = async (token: string) => (await fetch(`${ENGINE}/x/identity/me`, { headers: { Authorization: `Bearer ${token}` } })).ok

test.describe('the session token', () => {
	test.skip(!local, 'MEMBERS_FLOW_ENGINE must be a loopback engine')
	test.skip(!keepsNoToken, `@misiki/gocommerce-connector ${connectorVersion} keeps the token in the page; 0.122.0 does not`)
	test.use({ viewport: { width: 360, height: 780 } })

	// /sign-in is the members wall's page (it sends a guest home while "sign in to shop" is off), and the
	// Email button is there only when the store takes an email or a phone. The other members-flow specs
	// turn both on, but this one may run first, on a fresh store, so it turns them on itself.
	test.beforeAll(async () => {
		test.setTimeout(120_000)
		for (const [plugin, settings] of [
			['sign-in-to-shop', { show_products: true }],
			['identity', { login_method: 'email_or_phone' }]
		] as const) {
			const res = await fetch(`${ENGINE}/api/admin/plugins/${plugin}`, {
				method: 'PATCH',
				headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
				body: JSON.stringify({ enabled: true, settings })
			})
			if (!res.ok) throw new Error(`PATCH ${plugin}: ${res.status} ${await res.text()}`)
		}
		// The storefront keeps the store record a minute: wait until it shows its sign-in page.
		for (let i = 0; i < 45; i++) {
			if ((await fetch(`${STORE}/sign-in`, { redirect: 'manual' })).status === 200) return
			await new Promise((r) => setTimeout(r, 2000))
		}
		throw new Error('the storefront never showed its sign-in page: is members-only prices on?')
	})

	test('a shopper who signs in holds it only in an HttpOnly cookie no script can read', async ({ page, context }) => {
		const { email } = await account()
		await page.goto(`${STORE}/sign-in?show_auth=true&login=true`)
		await page.getByRole('button', { name: 'Email' }).click()
		await page.locator('input[type=email]:visible').fill(email)
		await page.locator('input[type=password]:visible').fill(PASSWORD)
		await page.locator('form button[type=submit]:visible').first().click()
		await page.waitForURL((u) => !u.pathname.startsWith('/sign-in'), { timeout: 20_000 })

		const session = (await context.cookies()).find((c) => c.name === 'connect.sid')
		expect(session?.httpOnly).toBe(true)
		expect(session?.sameSite).toBe('Lax')
		expect(session && (await engineKnows(session.value))).toBe(true)
		const days = ((session?.expires ?? 0) * 1000 - Date.now()) / 86_400_000
		expect(days).toBeGreaterThan(29)
		expect(days).toBeLessThanOrEqual(30)

		const { cookie, storage } = await readable(page)
		expect(cookie).not.toContain(session!.value)
		expect(cookie).not.toContain('connect.sid')
		expect(storage).not.toContain(session!.value)
		expect(cookie).toMatch(/(^|;\s*)me=/)

		// Signed in, as far as the account page goes, after a reload.
		await page.goto(`${STORE}/my/profile`)
		await expect(page).toHaveURL(/\/my\/profile/)
		await expect(page.locator('main')).toContainText(/session flow|profile/i)

		// Signing out, through the proxy as the connector does, ends the cookie and the engine's session.
		await page.request.post(`${STORE}/backend/x/identity/logout`, { headers: { 'x-session-cookie': '1' } })
		expect((await context.cookies()).find((c) => c.name === 'connect.sid')).toBeUndefined()
		expect(await engineKnows(session!.value)).toBe(false)
	})

	test('a token an older sign-in left in localStorage moves into the cookie on the next load', async ({ page, context }) => {
		const { token } = await account()
		// The token is planted from a page that runs none of the app: the layout checks for one once it is
		// drawn, which can be after goto returns, so planting it on the home page let that first load move it
		// before the wait below began, and the next load then had nothing left to move.
		await page.goto(`${STORE}/robots.txt`)
		const me = encodeURIComponent(JSON.stringify({ id: '1', userId: '1', role: 'USER', name: 'Session Flow' }))
		await context.addCookies([
			{ name: 'me', value: me, url: STORE },
			{ name: 'connect.sid', value: token, url: STORE }
		])
		await page.evaluate((t) => localStorage.setItem('gocommerce_token', t), token)

		const moved = page.waitForResponse((r) => r.url().endsWith('/x/session') && r.ok())
		await page.goto(`${STORE}/`)
		await moved
		await expect.poll(async () => (await readable(page)).storage).not.toContain(token)
		const session = (await context.cookies()).find((c) => c.name === 'connect.sid')
		expect(session?.value).toBe(token)
		expect(session?.httpOnly).toBe(true)
		expect((await readable(page)).cookie).not.toContain(token)
	})
})
