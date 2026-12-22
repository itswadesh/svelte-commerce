import { describe, expect, it } from 'vitest'
import { isUnknownHost, rememberUnknownHost, storeNotFoundResponse } from '../src/lib/server/unknown-host'

describe('unknown host cache', () => {
	it('remembers a host for a minute, then forgets it', () => {
		rememberUnknownHost('nope.example', 1000)
		expect(isUnknownHost('nope.example', 1000 + 59_000)).toBe(true)
		expect(isUnknownHost('nope.example', 1000 + 61_000)).toBe(false)
		expect(isUnknownHost('other.example', 1000)).toBe(false)
	})
	it('answers 404 as plain text', async () => {
		const res = storeNotFoundResponse()
		expect(res.status).toBe(404)
		expect(await res.text()).toBe('Store not found')
	})
})
