import { describe, expect, it, beforeEach } from 'vitest'
import { BOTPENGUIN_SRC, chatAllowedOn, loadBotPenguin, validBotId } from '../src/lib/components/common/botpenguin'

// BotPenguin's chatbot (GoCommerce D411).

describe('where the chat may load', () => {
	it('loads on shop pages and never where a shopper pays', () => {
		for (const path of ['/', '/products/chicken', '/cart', '/contact-us', '/categories/meat']) expect(chatAllowedOn(path)).toBe(true)
		for (const path of ['/checkout', '/checkout/address', '/checkout/payment', '/payment/cashfree', '/order/abc', '/subscription-success'])
			expect(chatAllowedOn(path)).toBe(false)
		// A page merely starting with the same letters is not checkout.
		expect(chatAllowedOn('/orders-help')).toBe(true)
	})
})

describe('the script', () => {
	beforeEach(() => {
		document.getElementById('BotPenguin-messenger-widget')?.remove()
	})

	it('is BotPenguin’s own: its CDN, with the bot’s IDs as the script’s text, once', () => {
		expect(loadBotPenguin(' 6ffd62fkb3013e15bc12ba60, 6ffd62fkb3013e15bc12ba60 ')).toBe(true)
		const s = document.getElementById('BotPenguin-messenger-widget') as HTMLScriptElement
		expect(s.src).toBe(BOTPENGUIN_SRC)
		expect(s.textContent).toBe('6ffd62fkb3013e15bc12ba60,6ffd62fkb3013e15bc12ba60')
		expect(loadBotPenguin('6ffd62fkb3013e15bc12ba60')).toBe(false)
		expect(document.querySelectorAll('#BotPenguin-messenger-widget')).toHaveLength(1)
	})

	it('never writes anything but IDs into the page', () => {
		for (const bad of ["6ffd62fkb3013e15bc12ba60';alert(1)//", '<script>', '', null]) {
			expect(validBotId(bad)).toBeNull()
			expect(loadBotPenguin(bad as string)).toBe(false)
		}
		expect(document.getElementById('BotPenguin-messenger-widget')).toBeNull()
	})
})
