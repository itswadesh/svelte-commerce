import { describe, expect, it } from 'vitest'
import { BUILT_LAYOUTS, FULL_THEMES, themeLayout, withLayoutOptions } from '../src/lib/theme/layouts/index'

const heirloom = { heading_font: 'cormorant-garamond', body_font: 'lato', background: '#15120E', accent: '#c9a45c', radius: 'none' }
const runway = { heading_font: 'montserrat', body_font: 'inter', background: '#ffffff', accent: '#0b0b0b' }
const ribbon = { heading_font: 'eb-garamond', body_font: 'source-sans-3', background: '#fff8f3', accent: '#8f1d33' }
const circuit = { heading_font: 'dm-sans', body_font: 'inter', background: '#f4f6f9', accent: '#2353d9' }
// The signature example: a layout that is not a full theme yet.
const glow = { heading_font: 'playfair-display', body_font: 'nunito', background: '#fff7f5', accent: '#a8456b' }

describe('themeLayout', () => {
	it('is the plain layout without settings', () => {
		expect(themeLayout(null)).toBeNull()
		expect(themeLayout({})).toBeNull()
	})
	it('names nothing from a signature now that every layout is a full theme', () => {
		for (const id of BUILT_LAYOUTS) expect(FULL_THEMES, id).toContain(id)
		expect(themeLayout(glow)).toBeNull()
		expect(themeLayout({ ...glow, accent: '#b08d57' })).toBeNull()
		expect(themeLayout({ ...glow, heading_font: 'lora' })).toBeNull()
	})
	it('never guesses a full theme from its colours and faces', () => {
		for (const id of FULL_THEMES) expect(BUILT_LAYOUTS).toContain(id)
		expect(themeLayout(heirloom)).toBeNull()
		expect(themeLayout({ ...heirloom, store_theme: 'heirloom' })).toBe('heirloom')
		expect(FULL_THEMES).toContain('runway')
		expect(themeLayout(runway)).toBeNull()
	})
	it('lets a preview name win over the signature of another theme', () => {
		expect(themeLayout({ ...glow, store_theme: 'heirloom' })).toBe('heirloom')
		expect(themeLayout({ ...glow, store_theme: 'runway' })).toBe('runway')
		expect(themeLayout({ ...glow, store_theme: 'ribbon' })).toBe('ribbon')
		expect(themeLayout({ ...glow, store_theme: 'circuit' })).toBe('circuit')
		expect(themeLayout({ ...heirloom, store_theme: 'aurum' })).toBeNull()
	})
	it('follows the engine when it names the theme', () => {
		expect(themeLayout({ store_theme: 'heirloom' })).toBe('heirloom')
		expect(themeLayout({ ...heirloom, store_theme: 'garden-bazaar' })).toBeNull()
	})
	it('draws Garnet only when the engine names it, as a full theme', () => {
		const garnet = { heading_font: 'oswald', body_font: 'dm-sans', background: '#FFFFFF', accent: '#520d12', radius: 'none' }
		// A full theme since 28 Dec 2026: its old signature names nothing; only the engine names it.
		expect(FULL_THEMES).toContain('garnet')
		expect(themeLayout(garnet)).toBeNull()
		expect(themeLayout({ store_theme: 'Garnet' })).toBe('garnet')
		expect(themeLayout({ ...ribbon, store_theme: 'garnet' })).toBe('garnet')
	})
	it('leaves a premium theme without a built layout as it is today', () => {
		expect(themeLayout({ store_theme: 'a-theme-with-no-layout' })).toBeNull()
		expect(themeLayout({ heading_font: 'eb-garamond', body_font: 'source-sans-3', background: '#ffffff', accent: '#000000' })).toBeNull()
	})
	it('draws Glow only when the engine names it, as a full theme', () => {
		// A full theme since 28 Dec 2026: its old signature names nothing; only the engine names it.
		expect(FULL_THEMES).toContain('glow')
		expect(themeLayout({ heading_font: 'playfair-display', body_font: 'nunito', background: '#fff7f5', accent: '#a8456b' })).toBeNull()
		expect(themeLayout({ store_theme: 'glow' })).toBe('glow')
	})
	it('draws Circuit only when the engine names it, and keeps its filters open', () => {
		expect(FULL_THEMES).toContain('circuit')
		expect(themeLayout(circuit)).toBeNull()
		expect(themeLayout({ store_theme: 'circuit' })).toBe('circuit')
		expect(withLayoutOptions({ ...circuit, store_theme: 'circuit', list_filters_desktop: 'drawer' })).toMatchObject({ list_filters_desktop: 'sidebar' })
	})
	it('draws Hearth only when the engine names it, and keeps its cards three across', () => {
		const hearth = { heading_font: 'libre-baskerville', body_font: 'work-sans', background: '#f6f1ea', accent: '#a4532c', list_columns_desktop: 'five' }
		// A full theme since 28 Dec 2026: its colours and faces alone name nothing.
		expect(FULL_THEMES).toContain('hearth')
		expect(themeLayout(hearth)).toBeNull()
		expect(themeLayout({ store_theme: 'hearth' })).toBe('hearth')
		expect(withLayoutOptions({ ...hearth, store_theme: 'hearth' })).toMatchObject({ list_columns_desktop: 'three', pdp_gallery: 'carousel' })
	})
	it('draws Playground only when the engine names it, and gives its cards a filled add button', () => {
		// A full theme since 28 Dec 2026: its colours and faces alone name nothing.
		const playground = { heading_font: 'nunito', body_font: 'nunito', background: '#fffdf6', accent: '#d6461f', card_add_to_cart: false }
		expect(FULL_THEMES).toContain('playground')
		expect(themeLayout(playground)).toBeNull()
		expect(themeLayout({ ...playground, store_theme: 'playground' })).toBe('playground')
		expect(withLayoutOptions({ ...playground, store_theme: 'playground' })).toMatchObject({ card_add_to_cart: true, card_add_style: 'filled' })
	})
	it('draws Ribbon only when the engine names it, as a full theme', () => {
		expect(FULL_THEMES).toContain('ribbon')
		expect(themeLayout(ribbon)).toBeNull()
		expect(themeLayout({ store_theme: 'ribbon' })).toBe('ribbon')
		expect(themeLayout({ ...heirloom, store_theme: 'ribbon' })).toBe('ribbon')
	})
	it('draws Runway only when the engine names it, as a full theme', () => {
		expect(themeLayout(runway)).toBeNull()
		expect(themeLayout({ store_theme: 'runway' })).toBe('runway')
		expect(themeLayout({ ...heirloom, store_theme: 'runway' })).toBe('runway')
	})
})

describe('withLayoutOptions', () => {
	it('gives Runway its filter drawer and stacked pictures over the store choice', () => {
		const out = withLayoutOptions({ ...runway, store_theme: 'runway', list_filters_desktop: 'sidebar', pdp_gallery: 'carousel', radius: 'none' })
		expect(out).toMatchObject({ list_filters_desktop: 'drawer', pdp_gallery: 'grid', radius: 'none' })
	})
	it('gives Market Day its add buttons, phone bar and side list', () => {
		// A full theme since 28 Dec 2026: drawn, and given its options, only when the engine names it.
		const marketDay = { heading_font: 'poppins', body_font: 'open-sans', background: '#fbfdf8', accent: '#1f7a3a', card_add_to_cart: false }
		expect(FULL_THEMES).toContain('market-day')
		expect(themeLayout(marketDay)).toBeNull()
		expect(themeLayout({ store_theme: 'market-day' })).toBe('market-day')
		expect(withLayoutOptions({ ...marketDay, store_theme: 'market-day' })).toMatchObject({ card_add_to_cart: true, mobile_bottom_bar: true, categories_layout_mobile: 'sidebar' })
	})
	it('leaves other settings as they are', () => {
		const plain = { heading_font: 'inter', list_filters_desktop: 'sidebar' }
		expect(withLayoutOptions(plain)).toBe(plain)
		expect(withLayoutOptions(heirloom)).toBe(heirloom)
		expect(withLayoutOptions(null)).toBeNull()
	})
})
