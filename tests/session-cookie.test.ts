import { describe, expect, it } from 'vitest'
import { hasSessionCookie, signedInFromMeCookie } from '$lib/core/utils/session-cookie'

describe('hasSessionCookie', () => {
	it('sees the me cookie first, middle and last', () => {
		expect(hasSessionCookie('me=%7B%22userId%22%3A%221%22%7D')).toBe(true)
		expect(hasSessionCookie('theme=dark; me=%7B%7D; lang=en')).toBe(true)
		expect(hasSessionCookie('lang=en; me=%7B%7D')).toBe(true)
	})

	it('is not fooled by cookies merely ending in "me"', () => {
		expect(hasSessionCookie('theme=dark')).toBe(false)
		expect(hasSessionCookie('storename=acme; welcome=1')).toBe(false)
	})

	it('treats a guest, a cleared cookie and an httpOnly-only session as signed out', () => {
		expect(hasSessionCookie('')).toBe(false)
		expect(hasSessionCookie('theme=dark; me=')).toBe(false)
		// connect.sid is httpOnly, so it never appears in document.cookie at all
		expect(hasSessionCookie('litekart_store_id=store_01')).toBe(false)
	})
})

describe('signedInFromMeCookie', () => {
	it('is signed in when the decoded me cookie names a user with a role', () => {
		expect(signedInFromMeCookie('{"userId":"7","role":"USER","firstName":"A"}')).toBe(true)
	})

	it('is a guest with no cookie, an empty or broken one, or a user the header would not show', () => {
		expect(signedInFromMeCookie(undefined)).toBe(false)
		expect(signedInFromMeCookie('')).toBe(false)
		expect(signedInFromMeCookie('{}')).toBe(false)
		expect(signedInFromMeCookie('not json')).toBe(false)
		expect(signedInFromMeCookie('null')).toBe(false)
		expect(signedInFromMeCookie('{"userId":"7"}')).toBe(false)
	})
})
