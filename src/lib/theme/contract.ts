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

	// The engine's catalogue (docs/theme-architecture.md, phase 3): what the panel's Premium themes list
	// shows and what a preview or "Use this theme" puts on the home page. A theme the engine lists has
	// all of these, a theme it does not list has none. `bun run themes:catalog` writes them, with the
	// rest of each manifest, to themes.catalog.json, which GoCommerce embeds.

	/** Its place in the panel's list, from 1. */
	order?: number
	/** One sentence for the theme's card. */
	summary?: string
	/** Theme settings laid over the store's own wherever the theme is on show (faces apart: `fonts`). */
	tokens?: Record<string, string | number | boolean>
	/** Its heading and body faces, as the theme settings name them. */
	fonts?: ThemeFonts
	/** Its home page, from a category look's starting page. */
	home?: ThemeHome
	/** Pictures of it, as paths on the admin panel (`card`: the 600×413 card picture). */
	previews?: { card: string }
}

export interface ThemeFonts {
	heading: string
	body: string
}

/** The four sections every category look's home page starts with (GoCommerce ext/layouts/looks.go). */
export type LookSection = 'hero' | 'grid' | 'story' | 'benefits'

/**
 * A theme's home page: the `look` (GoCommerce category look) whose words and pictures it starts from,
 * then its sections top to bottom. A section is one of the look's own, `from`, with settings laid over
 * it, or a new one with its `id`, `type` and whole `settings`. Each of the look's sections is used once.
 */
export interface ThemeHome {
	look: string
	sections: ThemeHomeSection[]
}

export type ThemeHomeSection =
	| { from: LookSection; settings: Record<string, unknown> }
	| { id: string; type: string; settings: Record<string, unknown> }

/** The part of a manifest the storefront itself reads (registry.ts). */
export type ThemeEntry = Pick<ThemeManifest, 'id' | 'name' | 'kind' | 'full' | 'signature' | 'options' | 'components'>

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
