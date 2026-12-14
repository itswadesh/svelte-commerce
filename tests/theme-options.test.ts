import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DEFAULT_THEME_OPTIONS, mobileBarButtons, themeOptions } from '$lib/composer/theme-options'
import { DENSITIES, TYPE_SCALES, cardSurfaceDeclarations, contrast, hexToTriplet, phoneTokenDeclarations, themeTokenCss, themeTokenDeclarations } from '$lib/composer/theme-tokens'

describe('themeOptions', () => {
	it("takes the storefront's own choices when the store set nothing", () => {
		expect(themeOptions(null)).toEqual(DEFAULT_THEME_OPTIONS)
		expect(themeOptions({}).list_columns_desktop).toBe('five')
		expect(themeOptions({}).pdp_low_stock_at).toBe(5)
		expect(themeOptions({}).card_badge).toBe('product_badge')
		expect(themeOptions({ card_badge: 'first_tag' }).card_badge).toBe('first_tag')
	})

	it("uses each setting the store made, from its list", () => {
		const o = themeOptions({
			card_badge: 'none',
			card_vendor: false,
			card_title_lines: 'two',
			card_add_to_cart: true,
			list_columns_mobile: 'one',
			list_columns_desktop: 'three',
			list_filters_desktop: 'drawer',
			pdp_gallery: 'grid',
			pdp_low_stock_at: 0,
			pdp_size_guide: '/pages/size-guide'
		})
		expect(o).toMatchObject({
			card_badge: 'none',
			card_vendor: false,
			card_title_lines: 'two',
			card_add_to_cart: true,
			list_columns_mobile: 'one',
			list_columns_desktop: 'three',
			list_filters_desktop: 'drawer',
			pdp_gallery: 'grid',
			pdp_low_stock_at: 0,
			pdp_size_guide: '/pages/size-guide'
		})
	})

	it('shows the whole name unless the store chose a line limit', () => {
		expect(themeOptions({}).card_title_lines).toBe('full')
		expect(themeOptions({ card_title_lines: 'one' }).card_title_lines).toBe('one')
		expect(themeOptions({ card_title_lines: 'three' }).card_title_lines).toBe('full')
	})

	it('drops anything outside the lists, so a value can only pick, never write', () => {
		const o = themeOptions({
			card_badge: 'bestseller',
			card_vendor: 'yes',
			list_columns_desktop: 6,
			pdp_low_stock_at: 50,
			pdp_size_guide: 'https://elsewhere.example/size'
		})
		expect(o.card_badge).toBe('product_badge')
		expect(o.card_vendor).toBe(true)
		expect(o.list_columns_desktop).toBe('five')
		expect(o.pdp_low_stock_at).toBe(5)
		expect(o.pdp_size_guide).toBe('')
		expect(themeOptions({ pdp_size_guide: '//elsewhere.example' }).pdp_size_guide).toBe('')
		expect(themeOptions({ pdp_size_guide: '/size"><script>' }).pdp_size_guide).toBe('')
		expect(themeOptions({ pdp_low_stock_at: 2.5 }).pdp_low_stock_at).toBe(5)
	})
})

describe('type, weight, density and sale settings', () => {
	it('sets the whole role ladder from one type_scale', () => {
		const d = themeTokenDeclarations({ type_scale: 'compact', heading_weight: 'semibold', density: 'spacious' })
		expect(d['--type-body']).toBe('0.875rem')
		expect(d['--type-label']).toBe('0.75rem')
		expect(d['--type-section-title']).toBe('clamp(1.375rem, 2.25vw, 1.75rem)')
		expect(d['--weight-heading']).toBe('600')
		expect(d['--space-section']).toBe('clamp(40px, 5vw, 72px)')
		expect(d['--grid-gap-x']).toBe('clamp(18px, 2vw, 28px)')
		expect(themeTokenDeclarations({ type_scale: 'large' })['--type-body']).toBe('1.125rem')
		expect(themeTokenDeclarations({ type_scale: 'huge', heading_weight: '900', density: 'tight' })).toEqual({})
	})

	it('moves every step of the ladder and every spacing token, at every size', () => {
		for (const scale of Object.values(TYPE_SCALES)) expect(Object.keys(scale)).toEqual(Object.keys(TYPE_SCALES.standard))
		for (const density of Object.values(DENSITIES)) expect(Object.keys(density)).toEqual(Object.keys(DENSITIES.compact))
	})

	it('darkens a sale colour until it reads as text on the page', () => {
		expect(themeTokenDeclarations({ sale: '#15803d' })['--sale']).toBe('142.4 71.8% 29.2%')
		// #86efac is 1.4:1 on white; the same green, darker, until it is 4.5:1.
		expect(themeTokenDeclarations({ sale: '#86efac' })['--sale']).toBe('141.6 77% 29%')
	})

	it("keeps src/app.css's defaults equal to the standard scale and the compact density", () => {
		const css = readFileSync('src/app.css', 'utf8')
		for (const [name, value] of Object.entries({ ...TYPE_SCALES.standard, ...DENSITIES.compact })) {
			expect(css, name).toContain(`${name}: ${value};`)
		}
	})
})

describe('phones', () => {
	it('step a larger density and type scale down on a phone, and leave compact alone', () => {
		expect(phoneTokenDeclarations({ density: 'spacious', type_scale: 'standard' })).toEqual({ ...DENSITIES.compact, ...TYPE_SCALES.compact })
		expect(phoneTokenDeclarations({ type_scale: 'large' })).toEqual(TYPE_SCALES.standard)
		expect(phoneTokenDeclarations({ density: 'compact', type_scale: 'compact' })).toEqual({})
		expect(phoneTokenDeclarations({})).toEqual({})
		expect(phoneTokenDeclarations(null)).toEqual({})
	})

	it('writes the phone step under its own media rule, after the store’s', () => {
		const css = themeTokenCss({ density: 'spacious' })
		expect(css).toContain('@media (max-width: 639px) { [data-theme][data-theme] { --container-gutter: clamp(16px, 4vw, 48px) !important;')
		expect(css.indexOf('@media')).toBeGreaterThan(css.indexOf('--container-gutter: clamp(24px, 6vw, 72px)'))
		expect(themeTokenCss({ accent: '#000000' })).not.toContain('@media')
	})

	it("keeps src/app.css's phone type equal to the compact scale", () => {
		const css = readFileSync('src/app.css', 'utf8')
		const phone = css.slice(css.indexOf('@media (max-width: 639px) {'))
		for (const [name, value] of Object.entries(TYPE_SCALES.compact)) expect(phone, name).toContain(`${name}: ${value};`)
	})
})

describe('the mobile bottom bar (GoCommerce D396)', () => {
	it('is off, with Home, Categories, Account and Cart, until the store says otherwise', () => {
		const o = themeOptions({})
		expect(o.mobile_bottom_bar).toBe(false)
		expect(mobileBarButtons(o)).toEqual(['home', 'categories', 'account', 'cart'])
	})

	it("draws the store's buttons in its order, leaves out none, and draws a repeat once", () => {
		const o = themeOptions({ mobile_bottom_bar: true, mobile_bar_1: 'wishlist', mobile_bar_2: 'none', mobile_bar_3: 'cart', mobile_bar_4: 'wishlist' })
		expect(o.mobile_bottom_bar).toBe(true)
		expect(mobileBarButtons(o)).toEqual(['wishlist', 'cart'])
	})

	it("can hold My orders, which opens the shopper's orders", async () => {
		const o = themeOptions({ mobile_bottom_bar: true, mobile_bar_1: 'home', mobile_bar_2: 'orders', mobile_bar_3: 'none', mobile_bar_4: 'none' })
		expect(mobileBarButtons(o)).toEqual(['home', 'orders'])
		const { readFileSync } = await import('node:fs')
		expect(readFileSync('src/lib/components/nav/bottom-nav.svelte', 'utf8')).toMatch(/orders: \{ label: 'My orders', icon: Package, href: '\/my\/orders' \}/)
	})

	it('keeps its own button where the store sent one it cannot draw', () => {
		expect(mobileBarButtons(themeOptions({ mobile_bar_1: 'offers', mobile_bar_2: 7 }))).toEqual(['home', 'categories', 'account', 'cart'])
	})
})

describe('the COD line and category cards on phones (GoCommerce D398)', () => {
	it('shows the COD line and two category cards across until the store says otherwise', () => {
		const o = themeOptions({})
		expect(o.pdp_cod_line).toBe(true)
		expect(o.categories_columns_mobile).toBe('two')
	})

	it("takes the store's choices and ignores anything off the list", () => {
		expect(themeOptions({ pdp_cod_line: false, categories_columns_mobile: 'three' })).toMatchObject({ pdp_cod_line: false, categories_columns_mobile: 'three' })
		expect(themeOptions({ pdp_cod_line: 'no', categories_columns_mobile: 'four' })).toMatchObject({ pdp_cod_line: true, categories_columns_mobile: 'two' })
	})
})

describe('card surface and quick add style', () => {
	it("keeps today's cards unless the store picks a surface or a filled button", () => {
		expect(themeOptions({})).toMatchObject({ card_background: '', card_add_style: 'outlined' })
		expect(cardSurfaceDeclarations('', {})).toEqual({})
		expect(themeOptions({ card_background: 'red', card_add_style: 'solid' })).toMatchObject({ card_background: '', card_add_style: 'outlined' })
		expect(themeOptions({ card_background: '#FFFFFF', card_add_style: 'filled' })).toMatchObject({ card_background: '#ffffff', card_add_style: 'filled' })
	})

	it('gives a white card on a dark page dark text that reads', () => {
		const d = cardSurfaceDeclarations('#ffffff', { background: '#212121', text: '#f5f5f5', accent: '#ede9fe', sale: '#4ade80' })
		expect(d['--ed-surface']).toBe('#ffffff')
		expect(contrast(d['--ed-ink'], '#ffffff')).toBeGreaterThanOrEqual(4.5)
		expect(d['--primary-ink']).toBe(hexToTriplet(d['--ed-ink']))
		expect(d['--sale']).toBeTruthy()
	})

	it("keeps the store's own text colour when it reads on the card", () => {
		expect(cardSurfaceDeclarations('#ffffff', { text: '#222244' })['--ed-ink']).toBe('#222244')
		expect(cardSurfaceDeclarations('#111111', {})['--ed-ink']).toBe('#ffffff')
	})
})

describe('categories page layout on a phone', () => {
	it('stays a grid unless the store picks the compact row', () => {
		expect(themeOptions({}).categories_layout_mobile).toBe('grid')
		expect(themeOptions({ categories_layout_mobile: 'carousel' }).categories_layout_mobile).toBe('grid')
		expect(themeOptions({ categories_layout_mobile: 'row' }).categories_layout_mobile).toBe('row')
	})
})

describe('categories page picture shape', () => {
	it('stays rounded unless the store picks the circle', () => {
		expect(themeOptions({}).categories_picture_shape).toBe('rounded')
		expect(themeOptions({ categories_picture_shape: 'oval' }).categories_picture_shape).toBe('rounded')
		expect(themeOptions({ categories_picture_shape: 'circle' }).categories_picture_shape).toBe('circle')
	})
})

describe('categories page item counts', () => {
	it('show unless the store turns them off (D564)', () => {
		expect(themeOptions({}).categories_item_count).toBe(true)
		expect(themeOptions({ categories_item_count: 'no' }).categories_item_count).toBe(true)
		expect(themeOptions({ categories_item_count: false }).categories_item_count).toBe(false)
	})
})

describe('category page product count', () => {
	it('shows unless the store hides it (D569)', () => {
		expect(themeOptions({}).list_hide_count).toBe(false)
		expect(themeOptions({ list_hide_count: 'yes' }).list_hide_count).toBe(false)
		expect(themeOptions({ list_hide_count: true }).list_hide_count).toBe(true)
	})
})

describe('categories page product rows', () => {
	it('stay off unless the store turns them on (D538)', () => {
		expect(themeOptions({}).categories_show_products).toBe(false)
		expect(themeOptions({ categories_show_products: 'yes' }).categories_show_products).toBe(false)
		expect(themeOptions({ categories_show_products: true }).categories_show_products).toBe(true)
	})
})

describe('categories page Pro sections (D555)', () => {
	it('are all absent when the engine sends none, as it does for a free store', () => {
		const o = themeOptions({})
		expect(o.categories_popular).toEqual([])
		expect(o.categories_featured).toBe('')
		expect(o.categories_popular_products).toBe('')
		expect(o.categories_latest).toBe(false)
		expect(o.categories_offers).toBe(false)
	})

	it('keep only site paths for popular categories, in order, at most twelve', () => {
		const o = themeOptions({
			categories_popular: [{ path: '/rings' }, { path: 'https://evil.example/x' }, { path: '//evil.example' }, { path: ' /earrings ' }, 'x', null]
		})
		expect(o.categories_popular).toEqual(['/rings', '/earrings'])
		const many = Array.from({ length: 20 }, (_, i) => ({ path: `/c${i}` }))
		expect(themeOptions({ categories_popular: many }).categories_popular).toHaveLength(12)
	})

	it('take a collection only as a positive whole id', () => {
		expect(themeOptions({ categories_featured: 7 }).categories_featured).toBe('7')
		expect(themeOptions({ categories_popular_products: 9 }).categories_popular_products).toBe('9')
		expect(themeOptions({ categories_featured: 'sale' }).categories_featured).toBe('')
		expect(themeOptions({ categories_featured: -1 }).categories_featured).toBe('')
		expect(themeOptions({ categories_featured: 1.5 }).categories_featured).toBe('')
	})

	it('take the switches only as true or false', () => {
		expect(themeOptions({ categories_latest: true, categories_offers: true }).categories_latest).toBe(true)
		expect(themeOptions({ categories_offers: 'yes' }).categories_offers).toBe(false)
	})
})
