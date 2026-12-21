/**
 * Theme layouts: the premium themes (GoCommerce D417) moving from "colours and a home page" to a
 * whole look, header to footer, as Garden Bazaar does (owner, 20 Dec 2026: "changing the theme,
 * changes the entire look and layout"). See docs/theme-layouts.md.
 *
 * A layout is not a separate theme name: the store stays on the default theme, so its tokens,
 * palette, members-only prices, bars and plugins all work as before, and the layout is structural
 * CSS scoped by `[data-layout='<id>']` on the shell, over hook classes the shared components carry.
 *
 * Which layout: the engine names it as `store_theme` in the theme settings (GoCommerce
 * ext/layouts/full_theme.go): a preview key's own theme first, then the store's activated theme, so a
 * preview wins over the active theme on every page of the visit and the live store is untouched.
 * A full theme (FULL_THEMES, Heirloom first) is only ever drawn when it is named: never guessed from
 * colours or faces (owner, 21 Dec 2026). The other premium themes still fall back to their signature
 * in the tokens (both faces, background and accent) for stores that copied one into their home page
 * before the engine named them; each drops out of SIGNATURES when it is made full. Only layouts this
 * build ships are returned, so a theme not yet built renders exactly as it does today.
 */

type Signature = { heading_font: string; body_font: string; background: string; accent: string }

/** The premium themes' signatures, from the engine's ext/layouts/premium.go. */
const SIGNATURES: Record<string, Signature> = {
	runway: { heading_font: 'montserrat', body_font: 'inter', background: '#ffffff', accent: '#0b0b0b' },
	glow: { heading_font: 'playfair-display', body_font: 'nunito', background: '#fff7f5', accent: '#a8456b' },
	'market-day': { heading_font: 'poppins', body_font: 'open-sans', background: '#fbfdf8', accent: '#1f7a3a' },
	circuit: { heading_font: 'dm-sans', body_font: 'inter', background: '#f4f6f9', accent: '#2353d9' },
	hearth: { heading_font: 'libre-baskerville', body_font: 'work-sans', background: '#f6f1ea', accent: '#a4532c' },
	playground: { heading_font: 'nunito', body_font: 'nunito', background: '#fffdf6', accent: '#d6461f' },
	ribbon: { heading_font: 'eb-garamond', body_font: 'source-sans-3', background: '#fff8f3', accent: '#8f1d33' },
	garnet: { heading_font: 'oswald', body_font: 'dm-sans', background: '#ffffff', accent: '#520d12' }
}

/**
 * The full themes: premium themes the engine can activate as the store's whole theme, drawn on every
 * page only when the engine names them. Must match `fullPremium` in GoCommerce ext/layouts/full_theme.go.
 */
export const FULL_THEMES: readonly string[] = ['heirloom']

/** The layouts this build draws. A premium theme joins this list when its layout ships. */
export const BUILT_LAYOUTS: readonly string[] = ['heirloom', 'runway', 'market-day', 'glow', 'circuit', 'hearth', 'playground', 'ribbon', 'garnet']

/**
 * Theme options a layout decides for itself, because its look depends on markup the option picks
 * and CSS cannot redraw: Runway keeps its filters in a drawer on every width and stacks the
 * product's pictures, whatever the store's own choice for those two is.
 */
const LAYOUT_OPTIONS: Record<string, Record<string, unknown>> = {
	runway: { list_filters_desktop: 'drawer', pdp_gallery: 'grid' },
	// Grocery: a full-width add button on every card, the phone bar on, and the Categories page as a
	// side list with round pictures on phones.
	'market-day': {
		card_add_to_cart: true,
		card_add_style: 'filled',
		mobile_bottom_bar: true,
		categories_layout_mobile: 'sidebar',
		categories_picture_shape: 'circle'
	},
	// Electronics: the filters stay open beside the listing on computers.
	circuit: { list_filters_desktop: 'sidebar' },
	// Home decor: landscape cards three across, and one wide picture at a time on the product page.
	hearth: { list_columns_desktop: 'three', pdp_gallery: 'carousel' },
	// Kids: every card has a bold, filled add button.
	playground: { card_add_to_cart: true, card_add_style: 'filled' }
}

/** These theme settings with the options their layout decides laid over them. */
export function withLayoutOptions<T extends Record<string, unknown> | null | undefined>(settings: T): T {
	const layout = themeLayout(settings)
	const over = layout ? LAYOUT_OPTIONS[layout] : undefined
	return over && settings ? ({ ...settings, ...over } as T) : settings
}

const same = (a: unknown, b: string) => typeof a === 'string' && a.trim().toLowerCase() === b

/** The layout to draw for these theme settings, or null for the plain default layout. */
export function themeLayout(settings: Record<string, unknown> | null | undefined): string | null {
	if (!settings) return null
	const named = typeof settings.store_theme === 'string' ? settings.store_theme.trim().toLowerCase() : ''
	if (named) return BUILT_LAYOUTS.includes(named) ? named : null
	for (const id of BUILT_LAYOUTS) {
		const sig = SIGNATURES[id]
		if (sig && (Object.keys(sig) as (keyof Signature)[]).every((k) => same(settings[k], sig[k]))) return id
	}
	return null
}
