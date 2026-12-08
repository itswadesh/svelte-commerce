import { describe, expect, it } from 'vitest'
import { deliveryAnswer } from '../src/lib/delivery-answer'

const form = (v: Record<string, string>) => {
	const f = new FormData()
	for (const [k, x] of Object.entries(v)) f.set(k, x)
	return f
}

describe('deliveryAnswer', () => {
	it('sends only what a cancellation needs', () => {
		expect(deliveryAnswer(form({ choice: 'cancel', phone: '98765 43210', address1: 'x' }))).toEqual({ choice: 'cancel' })
	})
	it('keeps a date and a phone for another attempt, and drops an address', () => {
		expect(deliveryAnswer(form({ choice: 'reattempt', date: '2026-12-09', phone: ' 9876543210 ', address1: 'x' }))).toEqual({
			choice: 'reattempt',
			date: '2026-12-09',
			phone: '9876543210'
		})
	})
	it('needs the new address', () => {
		expect(deliveryAnswer(form({ choice: 'address', address1: '  ' }))).toEqual({ error: 'Enter the new address.' })
		expect(deliveryAnswer(form({ choice: 'address', address1: '12 MG Road', address2: 'Near the temple' }))).toEqual({
			choice: 'address',
			address1: '12 MG Road',
			address2: 'Near the temple'
		})
	})
	it('refuses no choice', () => {
		expect(deliveryAnswer(form({}))).toEqual({ error: 'Choose what we should do.' })
	})
})
