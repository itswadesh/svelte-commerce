/**
 * Theme options Aurum decides for itself, because its look depends on markup the option picks:
 * the listing keeps its filters behind an "All filters" button over a full-width grid, and the
 * product page shows every picture in a two-column grid on a computer (owner, 21 Dec 2026: Aurum to
 * match the jeweller's look it was drawn from).
 */
export const AURUM_OPTIONS = { list_filters_desktop: 'drawer', pdp_gallery: 'grid' } as const

/** These theme settings with Aurum's own options laid over them. */
export function withAurumOptions<T extends Record<string, unknown> | null | undefined>(settings: T): T {
	return settings ? ({ ...settings, ...AURUM_OPTIONS } as T) : settings
}
