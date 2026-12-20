import { beforeEach, describe, expect, it, vi } from 'vitest'

// The engine's answer to GET /x/identity/me, per test.
const engine = vi.fn()
vi.mock('kitcommerce.config', () => ({ services: { userService: { engine } } }))

const { dropDeadSession, liveSession } = await import('$lib/server/store-plugins')

function jar(initial: Record<string, string>) {
	const values = new Map(Object.entries(initial))
	return {
		get: (name: string) => values.get(name),
		delete: (name: string) => void values.delete(name),
		names: () => [...values.keys()].sort()
	}
}

const ended = async () => {
	throw Object.assign(new Error('unauthorized'), { status: 401 })
}

// In a members-only-prices store (GoCommerce D449) a shopper whose session the engine had ended (a
// password reset, a block, expiry) kept the `me` cookie, which the header reads, so they were shown
// signed in with Sign out while every page said "Sign in to see prices" (All In One Store, 20 Dec).
describe('a session the engine has ended', () => {
	beforeEach(() => {
		engine.mockReset()
	})

	it('clears the header cookie with the session when the engine answers 401', async () => {
		engine.mockImplementation(ended)
		const cookies = jar({ me: '%7B%7D', 'connect.sid': 'dead-token', litekart_store_id: 's' })
		await expect(liveSession(cookies)).resolves.toBe(false)
		expect(cookies.names()).toEqual(['litekart_store_id'])
	})

	it('clears a header cookie left without any session', async () => {
		const cookies = jar({ me: '%7B%7D', litekart_store_id: 's' })
		await dropDeadSession(cookies)
		expect(cookies.names()).toEqual(['litekart_store_id'])
		expect(engine).not.toHaveBeenCalled()
	})

	it('asks the engine for a shopper shown as signed in, and signs out one it refuses', async () => {
		engine.mockImplementation(ended)
		const cookies = jar({ me: '%7B%7D', 'connect.sid': 'dead-token' })
		await dropDeadSession(cookies)
		expect(engine).toHaveBeenCalledWith('/x/identity/me', { headers: { Authorization: 'Bearer dead-token' } })
		expect(cookies.names()).toEqual([])
	})

	it('keeps a live session, a slow or failing engine, the sign-in marker and a guest as they are', async () => {
		engine.mockResolvedValue({ id: 1 })
		const live = jar({ me: '%7B%7D', 'connect.sid': 'good-token' })
		await dropDeadSession(live)
		expect(live.names()).toEqual(['connect.sid', 'me'])

		engine.mockImplementation(async () => {
			throw Object.assign(new Error('bad gateway'), { status: 502 })
		})
		const failing = jar({ me: '%7B%7D', 'connect.sid': 'good-token' })
		await dropDeadSession(failing)
		expect(failing.names()).toEqual(['connect.sid', 'me'])

		engine.mockReset()
		const marker = jar({ me: '%7B%7D', 'connect.sid': 'gocommerce' })
		await dropDeadSession(marker)
		expect(marker.names()).toEqual(['connect.sid', 'me'])
		expect(engine).not.toHaveBeenCalled()

		const guest = jar({ litekart_store_id: 's' })
		await dropDeadSession(guest)
		expect(guest.names()).toEqual(['litekart_store_id'])
	})
})
