import type { ThemeComponents, ThemeEntry, ThemeManifest } from './contract.js'

/**
 * The theme registry: every folder under src/themes with a theme.json is a theme (contract.ts).
 *
 * Only the manifests are in the shared bundle (a few hundred bytes each). A theme's styles and
 * components are separate chunks, loaded for a store that shows that theme: the root +layout.ts
 * loads them before the page renders, on the server and again before hydration, so the first paint
 * has them and no other store downloads them.
 */

// One glob per field the storefront reads, not the whole file: theme.json also holds the engine's catalogue
// (summary, tokens, home, previews: a couple of KB a theme), which no page draws, and Vite leaves a JSON
// file's top-level keys that nothing imports out of the bundle. Each field here is required by the schema.
const ids = import.meta.glob<string>('/src/themes/*/theme.json', { eager: true, import: 'id' })
const names = import.meta.glob<string>('/src/themes/*/theme.json', { eager: true, import: 'name' })
const kinds = import.meta.glob<ThemeManifest['kind']>('/src/themes/*/theme.json', { eager: true, import: 'kind' })
const fulls = import.meta.glob<boolean>('/src/themes/*/theme.json', { eager: true, import: 'full' })
const signatures = import.meta.glob<ThemeManifest['signature']>('/src/themes/*/theme.json', { eager: true, import: 'signature' })
const optionSets = import.meta.glob<ThemeManifest['options']>('/src/themes/*/theme.json', { eager: true, import: 'options' })
const slotLists = import.meta.glob<ThemeManifest['components']>('/src/themes/*/theme.json', { eager: true, import: 'components' })
const manifestFiles: Record<string, ThemeEntry> = Object.fromEntries(
	Object.keys(ids).map((path) => [
		path,
		{
			id: ids[path],
			name: names[path],
			kind: kinds[path],
			full: fulls[path],
			signature: signatures[path],
			options: optionSets[path],
			components: slotLists[path]
		}
	])
)
// `?inline`: the processed, minified CSS as a string, written into the page itself (+layout.svelte)
// like the store's own theme CSS, so the first paint waits on no extra file.
const styleFiles = import.meta.glob<string>('/src/themes/*/styles.css', { query: '?inline', import: 'default' })
const componentFiles = import.meta.glob<ThemeComponents>('/src/themes/*/components.ts', { import: 'default' })

const folderOf = (path: string) => path.split('/')[3]
function byFolder<T>(files: Record<string, T>): Map<string, T> {
	return new Map(Object.entries(files).map(([path, value]) => [folderOf(path), value]))
}

const manifests = byFolder(manifestFiles)
const styles = byFolder(styleFiles)
const components = byFolder(componentFiles)

/** Every theme this build ships, in folder order. */
export const THEMES: readonly ThemeEntry[] = [...manifests.values()]

export function themeManifest(id: string | null | undefined): ThemeEntry | null {
	return (id && manifests.get(id)) || null
}

/** Whether this build has a styles.css for the theme. */
export function hasThemeStyles(id: string): boolean {
	return styles.has(id)
}

const loadedStyles = new Map<string, string>()

/** The theme's styles if they are loaded already (the head reads them while it renders). */
export function loadedThemeStyles(id: string | null | undefined): string | null {
	return (id && loadedStyles.get(id)) || null
}

/** The theme's processed styles.css, or null for a theme without one. */
export async function loadThemeStyles(id: string | null | undefined): Promise<string | null> {
	if (!id) return null
	const cached = loadedStyles.get(id)
	if (cached !== undefined) return cached
	const load = styles.get(id)
	if (!load) return null
	const css = await load()
	loadedStyles.set(id, css)
	return css
}

/**
 * In the browser, the styles the server already wrote into the page (`<style id="theme-layout"
 * data-theme-id>`), so hydrating does not download them a second time.
 */
export function adoptServerThemeStyles(id: string | null | undefined): void {
	if (!id || loadedStyles.has(id) || typeof document === 'undefined') return
	const tag = document.getElementById('theme-layout')
	if (tag?.dataset.themeId === id && tag.textContent) loadedStyles.set(id, tag.textContent)
}

/** The parts the theme replaces, or none. */
export async function loadThemeComponents(id: string | null | undefined): Promise<ThemeComponents> {
	const load = id ? components.get(id) : undefined
	return load ? await load() : {}
}
