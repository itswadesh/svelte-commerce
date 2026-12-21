import { describe, expect, it } from 'vitest'
import { themeLayout } from '../src/lib/theme/layouts/index'

const heirloom = { heading_font: 'cormorant-garamond', body_font: 'lato', background: '#15120E', accent: '#c9a45c', radius: 'none' }

describe('themeLayout', () => {
	it('is the plain layout without settings', () => {
		expect(themeLayout(null)).toBeNull()
		expect(themeLayout({})).toBeNull()
	})
	it('names a built layout from its signature', () => {
		expect(themeLayout(heirloom)).toBe('heirloom')
	})
	it('drops the layout once the store changed part of the signature', () => {
		expect(themeLayout({ ...heirloom, accent: '#b08d57' })).toBeNull()
		expect(themeLayout({ ...heirloom, heading_font: 'playfair-display' })).toBeNull()
	})
	it('follows the engine when it names the theme', () => {
		expect(themeLayout({ store_theme: 'heirloom' })).toBe('heirloom')
		expect(themeLayout({ ...heirloom, store_theme: 'garden-bazaar' })).toBeNull()
	})
	it('leaves a premium theme without a built layout as it is today', () => {
		expect(themeLayout({ store_theme: 'runway' })).toBeNull()
		expect(themeLayout({ heading_font: 'montserrat', body_font: 'inter', background: '#ffffff', accent: '#0b0b0b' })).toBeNull()
	})
})
