import { adoptServerThemeStyles, loadThemeComponents, loadThemeStyles, themePackage } from '$lib/theme/registry.js'
import type { ThemeComponents } from '$lib/theme/contract.js'

/**
 * The active theme package's styles and parts (src/themes/<id>, docs/theme-architecture.md), loaded
 * here so the server draws them and the browser has them before it hydrates: no flash, and a store
 * on another theme never downloads them. The registry keeps the styles for +layout.svelte; on the
 * first page the browser takes them from the server's HTML instead of downloading them again.
 *
 * Typed as loosely as the server load's own result (`any`), so no page's data type changes.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function load({ data }: { data: any }): Promise<any> {
	// A layout over the default theme, or a store theme of its own (Garden Bazaar, Aurum).
	const id = themePackage(data?.theme)
	adoptServerThemeStyles(id)
	const [, themeParts]: [unknown, ThemeComponents] = await Promise.all([loadThemeStyles(id), loadThemeComponents(id)])
	return { ...data, themeParts }
}
