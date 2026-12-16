import { describe, expect, it, vi } from 'vitest'
import { resolveStorefrontTheme } from '$lib/theme/index.js'

vi.mock('$lib/theme/homepage-content.js', () => ({}))

describe('resolveStorefrontTheme', () => {
	it('uses the merchant theme across routes only on its own host', () => {
		const settings = { store_theme: 'garden-bazaar' }
		expect(resolveStorefrontTheme({}, 'shop.gamlabazaar.com', settings)).toMatchObject({ name: 'garden-bazaar', source: 'admin' })
		expect(resolveStorefrontTheme({}, 'shop.gamlabazaar.com', { storefront_style: 'garden' }).name).toBe('garden-bazaar')
		expect(resolveStorefrontTheme({}, 'shop.gamlabazaar.com', { ...settings, store_theme: 'default' }).name).toBe('default')
		expect(resolveStorefrontTheme({ theme: 'garden-bazaar' }, 'other.example', settings).name).toBe('default')
		expect(resolveStorefrontTheme({ theme: 'wine' }, 'shop.gamlabazaar.com.other', settings).name).toBe('wine')
	})

	it('uses the theme the backend names', () => {
		expect(resolveStorefrontTheme({ theme: { name: 'Wine' } })).toMatchObject({ name: 'wine', source: 'admin' })
		expect(resolveStorefrontTheme({ theme: 'lime' })).toMatchObject({ name: 'lime', source: 'admin' })
	})

	it('falls back to the default theme when the backend has no theme feature', () => {
		expect(resolveStorefrontTheme({ name: 'A Saleor store' })).toMatchObject({ name: 'default', source: 'default' })
		expect(resolveStorefrontTheme(undefined)).toMatchObject({ name: 'default', source: 'default' })
	})

	it('falls back to the default theme for a theme this build does not ship', () => {
		expect(resolveStorefrontTheme({ theme: { name: 'aurora' } })).toMatchObject({ name: 'default', source: 'default' })
	})
})
