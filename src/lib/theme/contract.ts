import type { Component } from 'svelte'

/**
 * The theme contract (docs/theme-architecture.md). A theme is a folder under src/themes/<id>/:
 *
 *   theme.json      ThemeManifest, the one record of the theme (schema: src/themes/theme.schema.json)
 *   styles.css      its whole look, scoped under [data-layout='<id>']; every style the theme needs,
 *                   its components' too, so the first paint is right before any script runs
 *   components.ts   optional: `export default { NotFound, ... } satisfies ThemeComponents`
 *
 * The registry (registry.ts) finds themes by these file names, so adding a theme edits no core file,
 * and loads a theme's styles and components only for a store that shows it.
 */

/** The four tokens that name a theme for stores that copied it into their home page before the engine named it. */
export interface ThemeSignature {
	heading_font: string
	body_font: string
	background: string
	accent: string
}

export interface ThemeManifest {
	/** Same as the folder name, and the engine's `store_theme` value. */
	id: string
	name: string
	niche?: string
	/** `layout`: structural CSS over the default theme, so every shared component and plugin keeps working. */
	kind: 'layout'
	/** Drawn on every page, and only when the engine names it (GoCommerce ext/layouts/full_theme.go, fullPremium). */
	full: boolean
	/** Null for a full theme, which is never guessed from tokens. */
	signature: ThemeSignature | null
	/** Theme settings the theme decides for itself because its look depends on markup they pick. */
	options: Record<string, unknown>
	/** Parts of the default theme it replaces; each is exported by its components.ts. */
	components: ThemeSlot[]
	notes?: string
}

/** The parts a theme may replace, and the props each gets. */
export interface ThemeComponents {
	/**
	 * The missing page, drawn by the three +error.svelte pages on a 404. `categories` is what the
	 * store calls its categories (taxonomy.many), passed in so a theme's part need not import it.
	 */
	NotFound?: Component<{ product?: boolean; categories?: string }>
}

export type ThemeSlot = keyof ThemeComponents

export const THEME_SLOTS: readonly ThemeSlot[] = ['NotFound']
