/** The engine's trust-badges plugin as the connector hands it over (`page.data.store.plugins.trustBadges`). */
export type TrustBadgesPlugin = { active?: boolean; badges?: unknown } | null | undefined

/** The store's own badges when its plugin is on with any, otherwise null. */
export function storeTrustBadges(plugin: TrustBadgesPlugin): string[] | null {
	if (!plugin?.active || !Array.isArray(plugin.badges)) return null
	const badges = plugin.badges.map((b) => String(b ?? '').trim()).filter(Boolean)
	return badges.length ? badges : null
}
