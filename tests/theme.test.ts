import { describe, expect, it, vi } from 'vitest'
import { resolveStorefrontTheme } from '$lib/theme/index.js'

vi.mock('$lib/theme/homepage-content.js', () => ({}))

describe('resolveStorefrontTheme', () => {
	it('uses Aurum only when activated for this store', () => {
		expect(resolveStorefrontTheme({ theme: 'aurum' }).name).toBe('default')
		expect(resolveStorefrontTheme({}, 'shop.gamlabazaar.com', { store_theme: 'aurum', storefront_style: 'garden' }))
			.toMatchObject({ name: 'aurum', source: 'admin' })
	})

	it('wears Garden Bazaar on any host the engine activated it for', () => {
		// The engine sends store_theme only after it checked the grant or the domain (ext/layouts
		// gardenEligible), so the storefront does not check the host again (demo.shopnx.in, 18 Dec 2026).
		const settings = { store_theme: 'garden-bazaar' }
		expect(resolveStorefrontTheme({}, 'shop.gamlabazaar.com', settings)).toMatchObject({ name: 'garden-bazaar', source: 'admin' })
		expect(resolveStorefrontTheme({}, 'demo.shopnx.in', settings)).toMatchObject({ name: 'garden-bazaar', source: 'admin' })
		expect(resolveStorefrontTheme({ theme: 'wine' }, 'demo.shopnx.in:3000', settings).name).toBe('garden-bazaar')
		expect(resolveStorefrontTheme({}, 'demo.shopnx.in', { ...settings, store_theme: 'default' }).name).toBe('default')
	})

	it('never takes Garden Bazaar from the store payload or a copied legacy layout elsewhere', () => {
		expect(resolveStorefrontTheme({ theme: 'garden-bazaar' }, 'other.example', null).name).toBe('default')
		expect(resolveStorefrontTheme({ theme: 'garden-bazaar' }, 'shop.gamlabazaar.com', null).name).toBe('default')
		// An older engine forwards the home layout's legacy flag as is: only Garden Bazaar's own domain may use it.
		expect(resolveStorefrontTheme({}, 'shop.gamlabazaar.com', { storefront_style: 'garden' }).name).toBe('garden-bazaar')
		expect(resolveStorefrontTheme({}, 'demo.shopnx.in', { storefront_style: 'garden' }).name).toBe('default')
		expect(resolveStorefrontTheme({ theme: 'wine' }, 'shop.gamlabazaar.com.other', { storefront_style: 'garden' }).name).toBe('wine')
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

	it('draws a full theme the engine names, over any active theme or store payload', () => {
		// A preview key names its theme and the engine sends it in place of the active one (GoCommerce
		// ext/layouts/full_theme.go): Heirloom on a Garden Bazaar store is Heirloom on every page.
		expect(resolveStorefrontTheme({ theme: 'garden-bazaar' }, 'demo.shopnx.in', { store_theme: 'heirloom' }))
			.toMatchObject({ name: 'default', layout: 'heirloom', source: 'admin' })
		expect(resolveStorefrontTheme({ theme: 'wine' }, 'demo.shopnx.in', { store_theme: 'heirloom' }))
			.toMatchObject({ name: 'default', layout: 'heirloom' })
		expect(resolveStorefrontTheme({}, 'demo.shopnx.in', { store_theme: 'garden-bazaar' }).layout).toBeNull()
		expect(resolveStorefrontTheme({}, 'demo.shopnx.in', { store_theme: 'aurum' }).layout).toBeNull()
	})

	it('never guesses Heirloom from its colours and faces', () => {
		const tokens = { heading_font: 'cormorant-garamond', body_font: 'lato', background: '#15120e', accent: '#c9a45c' }
		expect(resolveStorefrontTheme({}, 'demo.shopnx.in', tokens)).toMatchObject({ name: 'default', layout: null })
	})

	it('falls back to the plain store for a name this build does not draw', () => {
		expect(resolveStorefrontTheme({}, 'demo.shopnx.in', { store_theme: 'nope' })).toMatchObject({ name: 'default', layout: null })
	})
})
