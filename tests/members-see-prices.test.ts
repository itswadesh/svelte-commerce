import { describe, expect, it, vi } from 'vitest'
import { membersSeePrices } from '$lib/server/store-plugins'

// A signed-in shopper's engine read asks whether the store shows prices to members. The answer
// once came from a store-record read that could be waiting on this very request, and Suyaki's
// pages hung for everyone (11 Dec). These keep the signed-in path from waiting on that read.
describe('membersSeePrices', () => {
	it('answers from the store record already in locals, without reading it again', async () => {
		const read = vi.fn(() => new Promise<never>(() => {}))
		await expect(membersSeePrices({ storeDetails: { plugins: { pricesForMembers: { active: true } } } }, read)).resolves.toBe(true)
		await expect(membersSeePrices({ storeDetails: { plugins: {} } }, read)).resolves.toBe(false)
		expect(read).not.toHaveBeenCalled()
	})

	it('answers no to a read still in flight, rather than waiting on it', async () => {
		vi.useFakeTimers()
		try {
			const answer = membersSeePrices({}, () => new Promise<never>(() => {}))
			await vi.advanceTimersByTimeAsync(1)
			await expect(answer).resolves.toBe(false)
		} finally {
			vi.useRealTimers()
		}
	})

	it('uses a read that has already finished', async () => {
		await expect(membersSeePrices({}, async () => ({ pricesForMembers: { active: true } }))).resolves.toBe(true)
	})
})
