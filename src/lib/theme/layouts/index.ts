/**
 * Theme layouts: the premium themes (GoCommerce D417) moving from "colours and a home page" to a
 * whole look, header to footer, as Garden Bazaar does (owner, 20 Dec 2026: "changing the theme,
 * changes the entire look and layout"). See docs/theme-layouts.md.
 *
 * A layout is not a separate theme name: the store stays on the default theme, so its tokens,
 * palette, members-only prices, bars and plugins all work as before, and the layout is structural
 * CSS scoped by `[data-layout='<id>']` on the shell, over hook classes the shared components carry.
 *
 * Which layout: the engine names it as `store_theme` in the published theme settings once it sends
 * premium ids (as it does for Garden Bazaar). Until then, and for a store that used a premium theme
 * before that, the theme's own signature in the tokens it put in (both faces, background and accent)
 * names it. A store that changed any of those four has made the look its own and keeps the plain
 * default layout. Only layouts this build ships are returned, so a theme not yet built renders
 * exactly as it does today.
 */

type Signature = { heading_font: string; body_font: string; background: string; accent: string }

/** The premium themes' signatures, from the engine's ext/layouts/premium.go. */
const SIGNATURES: Record<string, Signature> = {
	heirloom: { heading_font: 'cormorant-garamond', body_font: 'lato', background: '#15120e', accent: '#c9a45c' },
	runway: { heading_font: 'montserrat', body_font: 'inter', background: '#ffffff', accent: '#0b0b0b' },
	glow: { heading_font: 'playfair-display', body_font: 'nunito', background: '#fff7f5', accent: '#a8456b' },
	'market-day': { heading_font: 'poppins', body_font: 'open-sans', background: '#fbfdf8', accent: '#1f7a3a' },
	circuit: { heading_font: 'dm-sans', body_font: 'inter', background: '#f4f6f9', accent: '#2353d9' },
	hearth: { heading_font: 'libre-baskerville', body_font: 'work-sans', background: '#f6f1ea', accent: '#a4532c' },
	playground: { heading_font: 'nunito', body_font: 'nunito', background: '#fffdf6', accent: '#d6461f' },
	ribbon: { heading_font: 'eb-garamond', body_font: 'source-sans-3', background: '#fff8f3', accent: '#8f1d33' }
}

/** The layouts this build draws. A premium theme joins this list when its layout ships. */
export const BUILT_LAYOUTS: readonly string[] = ['heirloom']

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
