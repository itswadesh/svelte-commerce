/**
 * The store's theme settings that choose behaviour rather than a colour or a size: what a product
 * card shows, how a listing is laid out, what the product page offers. Same source as the design
 * tokens (GoCommerce ext/layouts theme_settings, read by +layout.server.ts into
 * `page.data.themeSettings`), the same rule too: every value is checked against its list, and
 * anything unset or unrecognised takes the storefront's own choice below. Nothing a merchant types
 * is ever used as markup or CSS; the one free-text value, the size guide link, must be a site path.
 *
 * The defaults are the default theme's own look (docs/decisions.md, 2026-10-29).
 */

/** What a mobile bottom bar button can be (GoCommerce D396); 'none' leaves its place out. */
export const MOBILE_BAR_BUTTONS = ['home', 'categories', 'account', 'cart', 'wishlist', 'orders', 'explore', 'none'] as const

const CHOICES = {
	card_badge: ['none', 'product_badge', 'first_tag', 'first_highlight'],
	card_title_lines: ['full', 'one', 'two'],
	card_add_style: ['outlined', 'filled'],
	list_columns_mobile: ['one', 'two'],
	list_columns_desktop: ['three', 'four', 'five'],
	list_filters_desktop: ['sidebar', 'drawer'],
	pdp_gallery: ['carousel', 'grid'],
	categories_columns_mobile: ['one', 'two', 'three'],
	categories_layout_mobile: ['grid', 'row', 'sidebar'],
	categories_picture_shape: ['rounded', 'circle'],
	header_menu_align: ['left', 'center'],
	chat_button_side: ['left', 'right'],
	mobile_bar_1: MOBILE_BAR_BUTTONS,
	mobile_bar_2: MOBILE_BAR_BUTTONS,
	mobile_bar_3: MOBILE_BAR_BUTTONS,
	mobile_bar_4: MOBILE_BAR_BUTTONS
} as const

type Choice<K extends keyof typeof CHOICES> = (typeof CHOICES)[K][number]

export type ThemeOptions = { [K in keyof typeof CHOICES]: Choice<K> } & {
	card_vendor: boolean
	card_rating: boolean
	card_discount: boolean
	card_wishlist: boolean
	card_add_to_cart: boolean
	card_second_image: boolean
	/** A #rrggbb surface each card is drawn on, or '' for none (the cards sit on the page). */
	card_background: string
	list_subcategories: boolean
	list_quick_filters: boolean
	list_mobile_bar: boolean
	pdp_sticky_buy: boolean
	pdp_highlights_grid: boolean
	/** The "Cash on delivery available" line on a product page, when the store takes COD (GoCommerce D398). */
	pdp_cod_line: boolean
	/** A bar of buttons along the bottom on phones. Off unless the store turns it on. */
	mobile_bottom_bar: boolean
	/** Each top category's first products under the Categories page's pictures. Off unless the store turns it on (GoCommerce D538). */
	categories_show_products: boolean
	/** "4 items" under each category's name on the Categories page. On unless the store turns it off (GoCommerce D564). */
	categories_item_count: boolean
	/** Takes "4 products" off a category page's heading. Off unless the store turns it on (GoCommerce D569, Pro). */
	list_hide_count: boolean
	/** Category pages to show as a round row under the pictures, in the store's order (GoCommerce D555, Pro). */
	categories_popular: string[]
	/** A collection id whose first products show as "Featured", or '' for none (D555, Pro). */
	categories_featured: string
	/** A collection id whose first products show as "Popular", or '' for none (D555, Pro). */
	categories_popular_products: string
	/** The newest products (D555, Pro). */
	categories_latest: boolean
	/** The slides added for the Categories page, as an offers banner (D555, Pro). */
	categories_offers: boolean
	pdp_delivery_check: boolean
	/** Show "N left" at or below this many; 0 never shows it. */
	pdp_low_stock_at: number
	/** A path on this site, or '' for no size guide link. */
	pdp_size_guide: string
}

export const DEFAULT_THEME_OPTIONS: ThemeOptions = {
	card_badge: 'product_badge',
	card_vendor: true,
	card_title_lines: 'full',
	card_rating: true,
	card_discount: true,
	card_wishlist: true,
	card_add_to_cart: false,
	card_add_style: 'outlined',
	card_second_image: true,
	card_background: '',
	list_columns_mobile: 'two',
	list_columns_desktop: 'five',
	list_subcategories: true,
	list_quick_filters: true,
	list_filters_desktop: 'sidebar',
	list_mobile_bar: true,
	pdp_sticky_buy: true,
	pdp_gallery: 'carousel',
	pdp_highlights_grid: true,
	pdp_delivery_check: true,
	pdp_low_stock_at: 5,
	pdp_size_guide: '',
	pdp_cod_line: true,
	categories_columns_mobile: 'two',
	categories_layout_mobile: 'grid',
	categories_picture_shape: 'rounded',
	header_menu_align: 'left',
	chat_button_side: 'left',
	categories_show_products: false,
	categories_item_count: true,
	list_hide_count: false,
	categories_popular: [],
	categories_featured: '',
	categories_popular_products: '',
	categories_latest: false,
	categories_offers: false,
	mobile_bottom_bar: false,
	mobile_bar_1: 'home',
	mobile_bar_2: 'categories',
	mobile_bar_3: 'account',
	mobile_bar_4: 'cart'
}

/** A site path: one leading slash, no scheme or protocol-relative `//host`, nothing that ends a URL. */
const SITE_PATH = /^\/(?!\/)[\w\-./~%]*$/

export function themeOptions(settings: Record<string, unknown> | null | undefined): ThemeOptions {
	const s = settings ?? {}
	const out: ThemeOptions = { ...DEFAULT_THEME_OPTIONS }
	const writable = out as Record<string, unknown>
	for (const [key, allowed] of Object.entries(CHOICES)) {
		const value = s[key]
		if (typeof value === 'string' && (allowed as readonly string[]).includes(value)) writable[key] = value
	}
	for (const [key, fallback] of Object.entries(DEFAULT_THEME_OPTIONS)) {
		if (typeof fallback === 'boolean' && typeof s[key] === 'boolean') writable[key] = s[key]
	}
	const lowStock = s.pdp_low_stock_at
	if (typeof lowStock === 'number' && Number.isInteger(lowStock) && lowStock >= 0 && lowStock <= 20) out.pdp_low_stock_at = lowStock
	if (typeof s.pdp_size_guide === 'string') {
		const path = s.pdp_size_guide.trim()
		if (path === '' || SITE_PATH.test(path)) out.pdp_size_guide = path
	}
	// The engine sends these only to a Pro store (D555); unset, each section is simply absent.
	if (Array.isArray(s.categories_popular)) {
		out.categories_popular = s.categories_popular
			.map((item) => (typeof item?.path === 'string' ? item.path.trim() : ''))
			.filter((path) => SITE_PATH.test(path))
			.slice(0, 12)
	}
	for (const key of ['categories_featured', 'categories_popular_products'] as const) {
		const id = s[key]
		if (typeof id === 'number' && Number.isInteger(id) && id > 0) out[key] = String(id)
	}
	if (typeof s.card_background === 'string' && /^#[0-9a-f]{6}$/i.test(s.card_background)) out.card_background = s.card_background.toLowerCase()
	return out
}

/** Whether the store's bottom bar carries Account, which then takes the header's account icon's place on phones. */
export function accountInBottomBar(o: ThemeOptions): boolean {
	return o.mobile_bottom_bar && mobileBarButtons(o).includes('account')
}

/** The mobile bottom bar's buttons, in order: 'none' leaves its place out, and a repeat is drawn once. */
export function mobileBarButtons(o: ThemeOptions): Exclude<(typeof MOBILE_BAR_BUTTONS)[number], 'none'>[] {
	const out: Exclude<(typeof MOBILE_BAR_BUTTONS)[number], 'none'>[] = []
	for (const b of [o.mobile_bar_1, o.mobile_bar_2, o.mobile_bar_3, o.mobile_bar_4]) {
		if (b !== 'none' && !out.includes(b)) out.push(b)
	}
	return out
}
