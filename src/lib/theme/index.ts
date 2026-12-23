import { setsBothFonts, type ThemeSettings } from '$lib/composer/theme-tokens.js'
import { themeLayout } from './layouts/index.js'
import { THEMES, themeManifest } from './registry.js'

export { getThemeHomepageContent, resolveThemeContent, type ThemeHomepageContent } from './homepage-content.js'

export type StorefrontThemeName = 'default' | 'wine' | 'organic' | 'lime' | 'garden-bazaar' | 'aurum' | string

export interface StorefrontTheme {
	name: StorefrontThemeName
	source: 'admin' | 'default'
	available: string[]
	/**
	 * The premium layout drawn over the default theme (src/themes/<id>), or null. Set only when
	 * `name` is 'default'. Always present, so a page never works the layout out a second way.
	 */
	layout: string | null
}

/**
 * Themes this storefront build can render. It is deliberately NOT the catalogue: on Litekart the
 * catalogue comes from the API (`GET /api/themes`), which may list themes a given storefront
 * build does not have. This list is what the frontend ships.
 */
const STORE_THEMES = THEMES.filter((t) => t.kind === 'store').map((t) => t.id)
const AVAILABLE_THEMES = ['default', 'wine', 'organic', 'lime', 'noor', ...STORE_THEMES]
const DEFAULT_THEME = 'default'

// The default theme's Inter is self-hosted (src/app.css), so it has no entry here, and a theme
// package names its own faces in its theme.json (`fonts`).
const THEME_FONTS: Record<string, string> = {
	wine:
		'https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;700;900&family=Poppins:wght@300;400;500;600;700&family=Dancing+Script:wght@700&display=swap',
	organic:
		'https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&family=Nunito:wght@400;600;700;900&family=Open+Sans:ital,wght@0,300;0,400;0,600;0,700;1,400&display=swap',
	noor:
		'https://fonts.googleapis.com/css2?family=Cinzel:wght@400;500;600&family=Montserrat:wght@400;500;600;700&display=swap'
}

export function getThemeFontsUrl(theme: string): string | null {
	return storeThemeManifest(theme)?.fonts?.stylesheet || THEME_FONTS[theme] || null
}

/**
 * Whether the page preloads the self-hosted Inter: the default theme and a theme package that says it
 * uses it (Garden Bazaar), unless the store named both its fonts.
 */
export function preloadsInter(theme: string, settings?: ThemeSettings | null): boolean {
	return (theme === DEFAULT_THEME || !!storeThemeManifest(theme)?.fonts?.inter) && !setsBothFonts(settings)
}

/** The theme's manifest when it is a store theme package (src/themes/<id>, `kind: 'store'`). */
function storeThemeManifest(theme: string | null | undefined) {
	const manifest = themeManifest(theme)
	return manifest?.kind === 'store' ? manifest : null
}

/** A store theme package's browser bar colour (theme.json `themeColor`), or null. */
export function themeBarColor(theme: string): string | null {
	return storeThemeManifest(theme)?.themeColor || null
}

/**
 * Which theme to render: the one the backend names on the store record (`store.theme.name`, as
 * Litekart's admin sets it), else the default theme. A backend with no theme feature (Saleor,
 * Medusa, Shopify) gets the default theme, and so does a name this build does not ship. Owner
 * decision, docs/decisions.md 2026-10-27; there is deliberately no env override.
 */
export function resolveStorefrontTheme(store: any, host = '', settings?: Record<string, unknown> | null): StorefrontTheme {
	// `store.theme` is now a first-class object `{ name, content }`; older data may still be a
	// plain string. Read the name from either shape.
	const themeField = store?.theme
	const themeFieldName = typeof themeField === 'string' ? themeField : themeField?.name
	const adminTheme =
		themeFieldName ||
		store?.activeTheme ||
		store?.themeName ||
		store?.settings?.theme ||
		store?.plugins?.themeSettings?.theme ||
		store?.plugins?.themeSettings?.activeTheme
	const requested = String(adminTheme || '').trim().toLowerCase()
	// This theme carries a merchant's identity, so the store payload never opts a store into it.
	// The published theme's `store_theme` does: the engine adds it only for a store it found
	// eligible (granted, or served at Garden Bazaar's domain) that activated it, so it holds on
	// any host, demo.shopnx.in included (owner, 18 Dec 2026: "I activated in demo.shopnx.in").
	// The legacy `storefront_style` flag comes from older engines as the home layout wrote it,
	// where a copied layout could carry it, so it still counts only on Garden Bazaar's own domain.
	const ownDomain = host.toLowerCase().split(':')[0] === 'shop.gamlabazaar.com'
	const garden =
		settings?.store_theme === 'garden-bazaar' || (ownDomain && !settings?.store_theme && settings?.storefront_style === 'garden')
	// A store theme package (src/themes/<id>, `kind: 'store'`) the engine names is the whole theme.
	const storeTheme = typeof settings?.store_theme === 'string' && STORE_THEMES.includes(settings.store_theme) ? settings.store_theme : null
	const dedicated = garden ? 'garden-bazaar' : storeTheme
	// A premium layout the engine names (a preview key's theme, else the activated one; GoCommerce
	// ext/layouts/full_theme.go) is drawn over the default theme, whatever the store payload says.
	const layout = dedicated ? null : themeLayout(settings)
	const named = typeof settings?.store_theme === 'string' && layout === settings.store_theme
	const name = dedicated ?? (named || STORE_THEMES.includes(requested) ? DEFAULT_THEME : normalizeThemeName(requested))

	return {
		name,
		source: dedicated || named || name === requested ? 'admin' : 'default',
		available: AVAILABLE_THEMES,
		layout: name === DEFAULT_THEME ? layout : null
	}
}

export function normalizeThemeName(value: unknown): StorefrontThemeName {
	const name = String(value || '').trim().toLowerCase()
	return AVAILABLE_THEMES.includes(name) ? name : DEFAULT_THEME
}
