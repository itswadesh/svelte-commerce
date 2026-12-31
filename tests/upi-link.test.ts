import { describe, expect, it } from 'vitest'
import { readUpiLink } from '$lib/checkout/upi-link'

// T169: GPay, PhonePe and Paytm declined the one-tap link to a shop's personal UPI ID. The
// engine now marks a business ID's link as a merchant payment (mc and tr), and only that one
// may be offered as a button.
describe('readUpiLink', () => {
	it('reads a personal ID link as scan or pay by hand', () => {
		expect(readUpiLink('upi://pay?pa=rasoi@okhdfcbank&pn=Rasoi%20Bakery&am=1249.00&cu=INR&tn=GC-000007')).toEqual({
			amount: '1249.00',
			note: 'GC-000007',
			oneTap: false
		})
	})

	it('offers a merchant payment in one tap', () => {
		expect(readUpiLink('upi://pay?pa=rasoi@okhdfcbank&pn=Rasoi%20Bakery&mc=5411&tr=GC-000007&am=1249.00&cu=INR&tn=GC-000007').oneTap).toBe(true)
	})

	it.each([
		['a person’s code', 'upi://pay?pa=a@upi&pn=A&mc=0000&tr=GC-1&am=1.00&cu=INR&tn=GC-1'],
		['no reference', 'upi://pay?pa=a@upi&pn=A&mc=5411&am=1.00&cu=INR&tn=GC-1'],
		['a malformed code', 'upi://pay?pa=a@upi&pn=A&mc=54&tr=GC-1&am=1.00&cu=INR&tn=GC-1']
	])('does not offer one tap with %s', (_, url) => {
		expect(readUpiLink(url).oneTap).toBe(false)
	})

	it('reads nothing from what is not a UPI link', () => {
		for (const url of [undefined, null, '', 'https://example.com/?am=1.00', 'upi://pay?am=12.345']) {
			expect(readUpiLink(url).amount).toBe('')
			expect(readUpiLink(url).oneTap).toBe(false)
		}
	})
})
