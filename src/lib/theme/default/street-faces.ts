/**
 * The default theme's own faces (owner, 21 Dec 2026: the default theme follows India's big
 * youth-fashion stores, which set everything in a geometric sans). Montserrat (SIL Open Font
 * Licence) for headings and body, on the default theme with no premium layout, for any font the
 * store left unset. It rides on the theme editor's own font path (theme-tokens.ts: one stylesheet,
 * fetched and written into the page by the server, with a metric-matched fallback face), so a store
 * that picks its own font in the editor gets exactly what it picked.
 *
 * Only theme settings that exist are filled: a backend with no theme editor keeps the theme's Inter.
 */
type Settings = Record<string, unknown>

export const STREET_FACE = 'montserrat'

export function withStreetFaces<T extends Settings | null | undefined>(settings: T, theme: { name?: string; layout?: string | null } | null | undefined): T {
	if (!settings || typeof settings !== 'object') return settings
	if (theme?.name !== 'default' || theme?.layout) return settings
	const heading = typeof settings.heading_font === 'string' && settings.heading_font ? settings.heading_font : STREET_FACE
	const body = typeof settings.body_font === 'string' && settings.body_font ? settings.body_font : STREET_FACE
	if (heading === settings.heading_font && body === settings.body_font) return settings
	return { ...settings, heading_font: heading, body_font: body }
}
