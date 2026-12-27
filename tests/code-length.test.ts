import { describe, expect, it } from 'vitest'
import { codeBoxes, codeComplete, codeFilled, codeLengthFrom, codeLockedMessage, isCodeShape } from '../src/lib/utils/code-length'

describe('code length', () => {
	it('takes the length the engine named, and nothing else', () => {
		expect(codeLengthFrom({ expiresInMinutes: 10, codeLength: 6 })).toBe(6)
		expect(codeLengthFrom({ expiresInMinutes: 10, codeLength: 4 })).toBe(4)
		expect(codeLengthFrom({ expiresInMinutes: 10 })).toBeNull()
		expect(codeLengthFrom({ codeLength: 9 })).toBeNull()
		expect(codeLengthFrom(undefined)).toBeNull()
	})

	it('draws six boxes until the engine says otherwise', () => {
		expect(codeBoxes(null)).toBe(6)
		expect(codeBoxes(6)).toBe(6)
		expect(codeBoxes(4)).toBe(4)
	})

	it('checks a code by itself only once every box is filled', () => {
		expect(codeFilled('1234', null)).toBe(false)
		expect(codeFilled('123456', null)).toBe(true)
		expect(codeFilled('1234', 4)).toBe(true)
		expect(codeFilled('12345a', 6)).toBe(false)
	})

	// A 4-digit code sent just before the change, or by an engine not yet updated, still signs in.
	it('lets Continue send four digits while the length is unknown, and only the named length after', () => {
		expect(codeComplete('1234', null)).toBe(true)
		expect(codeComplete('123456', null)).toBe(true)
		expect(codeComplete('12345', null)).toBe(false)
		expect(codeComplete('1234', 6)).toBe(false)
		expect(codeComplete('123456', 6)).toBe(true)
		expect(codeComplete('123456', 4)).toBe(false)
	})

	it('reads a 4- or 6-digit code from the text Chrome fills in', () => {
		expect(isCodeShape('042017')).toBe(true)
		expect(isCodeShape('0420')).toBe(true)
		expect(isCodeShape('04201')).toBe(false)
		expect(isCodeShape(undefined)).toBe(false)
	})

	it('gives the engine\'s wording for a paused number, or works out the wait itself', () => {
		const said = 'Too many wrong codes were entered for this phone number, so codes are paused to keep it safe. Try again in 6 hours.'
		expect(codeLockedMessage({ code: 'code_locked', message: said })).toBe(said)
		expect(codeLockedMessage({ code: 'code_locked', details: { retry_after_seconds: 3600 } })).toMatch(/Try again in an hour\.$/)
		expect(codeLockedMessage({ code: 'code_locked', details: { retry_after_seconds: 86400 } })).toMatch(/Try again in 24 hours\.$/)
		expect(codeLockedMessage({ code: 'code_locked', details: { retry_after_seconds: 600 } })).toMatch(/Try again in 10 minutes\.$/)
		expect(codeLockedMessage({ code: 'invalid_code', message: 'wrong' })).toBeNull()
	})
})
