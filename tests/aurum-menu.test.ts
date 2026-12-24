import { describe, expect, it } from 'vitest'
import { aurumMenu } from '../src/themes/aurum/menu.js'
import { withThemeOptions } from '$lib/theme/registry.js'

describe('aurumMenu', () => {
	it('reads the header menu with its second level from either nesting', () => {
		const store = {
			menu: [
				{ menuId: 'footer', items: [{ name: 'About', link: '/about-us' }] },
				{
					menuId: 'header',
					items: [
						{ name: 'Rings', link: '/rings', items: [{ name: 'Solitaire', link: '/rings-solitaire' }] },
						{ name: 'Earrings', slug: 'earrings', children: [{ name: 'Hoops', slug: 'earrings-hoops' }] },
						{ name: 'Contact', link: '/contact-us' }
					]
				}
			]
		}
		expect(aurumMenu(store)).toEqual([
			{ name: 'Rings', href: '/rings', children: [{ name: 'Solitaire', href: '/rings-solitaire' }] },
			{ name: 'Earrings', href: '/earrings', children: [{ name: 'Hoops', href: '/earrings-hoops' }] },
			{ name: 'Contact', href: '/contact-us', children: [] }
		])
	})

	it('leaves out nodes without a name or a safe link', () => {
		const store = {
			menu: [{ menuId: 'header', items: [
				{ name: 'Bad', link: 'javascript:alert(1)' },
				{ name: '', link: '/x' },
				{ name: 'Shop', link: '/products', items: [{ name: 'Evil', link: '//other.site' }, { name: 'New', link: '/new' }] }
			] }]
		}
		expect(aurumMenu(store)).toEqual([{ name: 'Shop', href: '/products', children: [{ name: 'New', href: '/new' }] }])
	})

	it('gives nothing for a store with no header menu', () => {
		expect(aurumMenu({})).toEqual([])
		expect(aurumMenu(null)).toEqual([])
	})
})

describe("Aurum's own options (theme.json)", () => {
	it('keeps the filters in a drawer and the pictures in a grid, over the store choice', () => {
		expect(withThemeOptions('aurum', { list_filters_desktop: 'sidebar', pdp_gallery: 'carousel', card_rating: true }))
			.toEqual({ list_filters_desktop: 'drawer', pdp_gallery: 'grid', card_rating: true })
		expect(withThemeOptions('aurum', null)).toBeNull()
		expect(withThemeOptions('lime', { pdp_gallery: 'carousel' })).toEqual({ pdp_gallery: 'carousel' })
	})
})
