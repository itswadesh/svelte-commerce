import type { ThemeComponents, ThemeEntry } from './contract.js'

/**
 * The theme registry: every folder under src/themes with a theme.json is a theme (contract.ts).
 *
 * Only the manifests are in the shared bundle (a few hundred bytes each). A theme's styles and
 * components are separate chunks, loaded for a store that shows that theme: the root +layout.ts
 * loads them before the page renders, on the server and again before hydration, so the first paint
 * has them and no other store downloads them.
 */

// themes.runtime.json is written by `bun run themes:catalog` (and checked by themes:check): per theme folder, only
// the fields below. theme.json also holds the engine's catalogue (summary, tokens, home, previews), which no page
// draws and which must not reach a shopper's bundle, so it is never imported here.
import runtime from '../../themes/themes.runtime.json'
const manifestEntries = runtime as unknown as Record<string, ThemeEntry>
// `?inline`: the processed, minified CSS as a string, written into the page itself (+layout.svelte)
// like the store's own theme CSS, so the first paint waits on no extra file.
const styleFiles = import.meta.glob<string>('/src/themes/*/styles.css', { query: '?inline', import: 'default' })
const componentFiles = import.meta.glob<ThemeComponents>('/src/themes/*/components.ts', { import: 'default' })

const folderOf = (path: string) => path.split('/')[3]
function byFolder<T>(files: Record<string, T>): Map<string, T> {
	return new Map(Object.entries(files).map(([path, value]) => [folderOf(path), value]))
}

const manifests = new Map(Object.entries(manifestEntries))
const styles = byFolder(styleFiles)
const components = byFolder(componentFiles)

/** Every theme this build ships, in folder order. */
export const THEMES: readonly ThemeEntry[] = [...manifests.values()]

export function themeManifest(id: string | null | undefined): ThemeEntry | null {
	return (id && manifests.get(id)) || null
}

/**
 * The theme package a page draws: the premium layout over the default theme, else the theme itself
 * when it is a package of its own (`kind: 'store'` or `'legacy'`), else none. Its styles and parts are
 * what load.
 */
export function themePackage(theme: { name?: string | null; layout?: string | null } | null | undefined): string | null {
	if (theme?.layout) return theme.layout
	const kind = themeManifest(theme?.name)?.kind
	return kind === 'store' || kind === 'legacy' ? (theme?.name ?? null) : null
}

/** These theme settings with the options a store theme decides for itself (theme.json `options`) laid over them. */
export function withThemeOptions<T extends Record<string, unknown> | null | undefined>(id: string | null | undefined, settings: T): T {
	const over = themeManifest(id)?.options
	return over && Object.keys(over).length && settings ? ({ ...settings, ...over } as T) : settings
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
