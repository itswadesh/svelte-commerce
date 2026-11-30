import { describe, expect, it } from 'vitest'
import { accountLinks, accountMenuHandle } from '$lib/composer/account-menu'

describe('the account menu (GoCommerce D397)', () => {
	it('is named only when the published header picks one', () => {
		expect(accountMenuHandle(null)).toBe(null)
		expect(accountMenuHandle({ header: { preview: false, settings: {}, menu: null }, footer: null })).toBe(null)
		expect(accountMenuHandle({ header: { preview: false, settings: { account_menu: ' account ' }, menu: null }, footer: null })).toBe('account')
		expect(accountMenuHandle({ header: { preview: false, settings: { account_menu: 7 }, menu: null }, footer: null })).toBe(null)
	})

	it('lists the links in order, sub-links after their parent, and drops what is not a link', () => {
		const links = accountLinks({
			items: [
				{ name: 'Contact us', link: '/contact-us' },
				{ name: 'Help', link: '/help', items: [{ name: 'Returns', link: '/pages/returns' }] },
				{ name: 'Blog', link: 'https://blog.example.com' },
				{ name: 'Bad', link: 'javascript:alert(1)' },
				{ name: 'Elsewhere', link: '//evil.example' },
				{ name: '', link: '/nameless' }
			]
		})
		expect(links).toEqual([
			{ name: 'Contact us', link: '/contact-us' },
			{ name: 'Help', link: '/help' },
			{ name: 'Returns', link: '/pages/returns' },
			{ name: 'Blog', link: 'https://blog.example.com' }
		])
		expect(accountLinks(null)).toEqual([])
	})
})
