import { describe, expect, it, vi } from 'vitest'
import { membersSeePrices } from '$lib/server/store-plugins'

// A signed-in shopper's engine read asks whether the store shows prices to members. The answer
// once came from a store-record read that could be waiting on this very request, and Suyaki's
// pages hung for everyone (11 Dec). These keep the signed-in path from waiting on that read for
// long, and keep it from answering no just because the store's record was being read again.
const never = () => new Promise<never>(() => {})
const on = async () => ({ pricesForMembers: { active: true } })
const off = async () => ({ pricesForMembers: { active: false } })
let hosts = 0
const freshHost = () => {
	const host = `store-${++hosts}.example.com`
	return () => host
}

describe('membersSeePrices', () => {
	it('answers from the store record already in locals, without reading it again', async () => {
		const read = vi.fn(never)
		await expect(membersSeePrices({ storeDetails: { plugins: { pricesForMembers: { active: true } } } }, read, freshHost())).resolves.toBe(true)
		await expect(membersSeePrices({ storeDetails: { plugins: {} } }, read, freshHost())).resolves.toBe(false)
		expect(read).not.toHaveBeenCalled()
	})

	it('uses a read that has already finished', async () => {
		await expect(membersSeePrices({}, on, freshHost())).resolves.toBe(true)
		await expect(membersSeePrices({}, off, freshHost())).resolves.toBe(false)
	})

	// The record is kept a minute, so in a quiet store most reads find it being read again. A shopper
	// who signed up and came back a minute later was shown "Sign in to see prices" (26 Dec).
	it('answers what the last finished read said while the record is read again', async () => {
		const host = freshHost()
		await membersSeePrices({}, on, host)
		vi.useFakeTimers()
		try {
			const answer = membersSeePrices({}, never, host)
			await vi.advanceTimersByTimeAsync(1)
			await expect(answer).resolves.toBe(true)
		} finally {
			vi.useRealTimers()
		}
	})

	it('learns a switch turned off from the next read that finishes', async () => {
		const host = freshHost()
		await membersSeePrices({}, on, host)
		await membersSeePrices({}, off, host)
		vi.useFakeTimers()
		try {
			const answer = membersSeePrices({}, never, host)
			await vi.advanceTimersByTimeAsync(1)
			await expect(answer).resolves.toBe(false)
		} finally {
			vi.useRealTimers()
		}
	})

	it('waits a little for a store it has never read, and takes the answer when it comes', async () => {
		vi.useFakeTimers()
		try {
			const answer = membersSeePrices(
				{},
				() => new Promise((done) => setTimeout(() => done({ pricesForMembers: { active: true } }), 200)),
				freshHost()
			)
			await vi.advanceTimersByTimeAsync(200)
			await expect(answer).resolves.toBe(true)
		} finally {
			vi.useRealTimers()
		}
	})

	it('never hangs on a read that is waiting on this very request', async () => {
		vi.useFakeTimers()
		try {
			const answer = membersSeePrices({}, never, freshHost())
			await vi.advanceTimersByTimeAsync(1500)
			await expect(answer).resolves.toBe(false)
		} finally {
			vi.useRealTimers()
		}
	})

	it('treats a failed read as no answer, not as an error', async () => {
		vi.useFakeTimers()
		try {
			const answer = membersSeePrices({}, () => Promise.reject(new Error('engine down')), freshHost())
			await vi.advanceTimersByTimeAsync(1500)
			await expect(answer).resolves.toBe(false)
		} finally {
			vi.useRealTimers()
		}
	})
})
