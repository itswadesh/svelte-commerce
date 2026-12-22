/**
 * Theme layouts: the premium themes (GoCommerce D417) moving from "colours and a home page" to a
 * whole look, header to footer, as Garden Bazaar does (owner, 20 Dec 2026: "changing the theme,
 * changes the entire look and layout"). See docs/theme-layouts.md and docs/theme-architecture.md.
 *
 * A layout is not a separate theme name: the store stays on the default theme, so its tokens,
 * palette, members-only prices, bars and plugins all work as before, and the layout is structural
 * CSS scoped by `[data-layout='<id>']` on the shell, over hook classes the shared components carry.
 * Each layout is a theme package, src/themes/<id> (theme.json, styles.css, components.ts); this file
 * only decides which one is on show, from the manifests in the registry.
 *
 * Which layout: the engine names it as `store_theme` in the theme settings (GoCommerce
 * ext/layouts/full_theme.go): a preview key's own theme first, then the store's activated theme, so a
 * preview wins over the active theme on every page of the visit and the live store is untouched.
 * A full theme (`full: true` in theme.json, Heirloom first) is only ever drawn when it is named: never
 * guessed from colours or faces (owner, 21 Dec 2026). The other premium themes still fall back to their
 * `signature` in the tokens (both faces, background and accent) for stores that copied one into their
 * home page before the engine named them; a theme drops its signature when it is made full. Only
 * layouts this build ships are returned, so a theme not yet built renders exactly as it does today.
 */
import type { ThemeSignature } from '../contract.js'
import { THEMES, hasThemeStyles } from '../registry.js'

const LAYOUTS = THEMES.filter((t) => t.kind === 'layout' && hasThemeStyles(t.id))

/**
 * The full themes: premium themes the engine can activate as the store's whole theme, drawn on every
 * page only when the engine names them. Must match `fullPremium` in GoCommerce ext/layouts/full_theme.go.
 */
export const FULL_THEMES: readonly string[] = LAYOUTS.filter((t) => t.full).map((t) => t.id)

/** The layouts this build draws. A premium theme joins this list when its package ships. */
export const BUILT_LAYOUTS: readonly string[] = LAYOUTS.map((t) => t.id)

const OPTIONS = new Map(LAYOUTS.map((t) => [t.id, t.options]))

/** These theme settings with the options their layout decides laid over them (theme.json `options`). */
export function withLayoutOptions<T extends Record<string, unknown> | null | undefined>(settings: T): T {
	const layout = themeLayout(settings)
	const over = layout ? OPTIONS.get(layout) : undefined
	return over && Object.keys(over).length && settings ? ({ ...settings, ...over } as T) : settings
}

const same = (a: unknown, b: string) => typeof a === 'string' && a.trim().toLowerCase() === b

/** The layout to draw for these theme settings, or null for the plain default layout. */
export function themeLayout(settings: Record<string, unknown> | null | undefined): string | null {
	if (!settings) return null
	const named = typeof settings.store_theme === 'string' ? settings.store_theme.trim().toLowerCase() : ''
	if (named) return BUILT_LAYOUTS.includes(named) ? named : null
	for (const { id, full, signature } of LAYOUTS) {
		if (full || !signature) continue
		if ((Object.keys(signature) as (keyof ThemeSignature)[]).every((k) => same(settings[k], signature[k]))) return id
	}
	return null
}
