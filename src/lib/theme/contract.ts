import type { Component } from 'svelte'
import type { Product } from '$lib/core/types/index.js'
import type { ComposerSection } from '$lib/composer/helpers.js'
import type { GardenCategoryInput } from './store-kit/home.js'
import type { ThemeHomepageProps } from './homepages.js'
import type { ThemeHomepageContent } from './types.js'

/** What core's footer hands a theme's own (footer.svelte). */
export interface ThemeFooterProps {
	footer?: NonNullable<ThemeHomepageContent['footer']>
	brandName?: string
	description?: string
}

/** What core's header hands a theme's own (nav.svelte). */
export interface ThemeNavProps {
	navModule: unknown
	wishlistPlugin: unknown
	wishlistState: unknown
	userState: unknown
	storeData: unknown
	themeContent: unknown
	pathname: string
	/** The store's phone bottom bar carries Account (D396), so a header may hide its own below md. */
	accountOnBar: boolean
}

/**
 * The theme contract (docs/theme-architecture.md). A theme is a folder under src/themes/<id>/:
 *
 *   theme.json      ThemeManifest, the one record of the theme (schema: src/themes/theme.schema.json)
 *   styles.css      its whole look, scoped under [data-layout='<id>'] (a layout) or [data-theme='<id>']
 *                   (a store theme); every style the theme needs,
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
	/**
	 * `layout`: structural CSS over the default theme, so every shared component and plugin keeps working.
	 * `store`: a whole theme of its own (`data-theme='<id>'`), its parts replacing core's header, footer
	 * and home page; only the engine names one (`store_theme`), for a store it found eligible.
	 * `legacy`: a Litekart theme of its own (Lime, Noor, Wine, Organic), `data-theme='<id>'`, picked by the
	 * store record's theme name; its tokens are in app.css and its parts carry their own styles.
	 */
	kind: 'layout' | 'store' | 'legacy'
	/** Drawn on every page, and only when the engine names it (GoCommerce ext/layouts/full_theme.go, fullPremium). */
	full: boolean
	/** Null for a full theme, which is never guessed from tokens. */
	signature: ThemeSignature | null
	/** Theme settings the theme decides for itself because its look depends on markup they pick. */
	options: Record<string, unknown>
	/** Parts of the default theme it replaces; each is exported by its components.ts. */
	components: ThemeSlot[]
	/** A store theme's browser bar colour (`<meta name="theme-color">`). */
	themeColor?: string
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
	/**
	 * Faces. Two groups share the key: a store or legacy theme's own (`stylesheet`, a font stylesheet the page
	 * links, as Aurum's Prata and Google Sans; `inter`, whether the page preloads the self-hosted Inter), and
	 * a catalogue theme's `heading` and `body`, as the theme settings name them (both or neither).
	 */
	fonts?: ThemeFonts
	/** Its home page, from a category look's starting page. */
	home?: ThemeHome
	/** Pictures of it, as paths on the admin panel (`card`: the 600×413 card picture). */
	previews?: { card: string }
}

export interface ThemeFonts {
	stylesheet?: string
	inter?: boolean
	heading?: string
	body?: string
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
export type ThemeEntry = Pick<ThemeManifest, 'id' | 'name' | 'kind' | 'full' | 'signature' | 'options' | 'components'> &
	Partial<Pick<ThemeManifest, 'fonts' | 'themeColor'>>

/** The parts a theme may replace, and the props each gets. */
export interface ThemeComponents {
	/**
	 * The missing page, drawn by the three +error.svelte pages on a 404. `categories` is what the
	 * store calls its categories (taxonomy.many), passed in so a theme's part need not import it.
	 */
	NotFound?: Component<{ product?: boolean; categories?: string }>
	/** The header, in place of core's (nav.svelte), handed what core's header knows; a theme may take none of it. */
	Nav?: Component<ThemeNavProps> | Component<Record<string, never>>
	/** The footer, in place of core's (footer.svelte), handed the theme's footer copy and the store's name and description. */
	Footer?: Component<ThemeFooterProps> | Component<Record<string, never>>
	/** The header on the bag page (/checkout/cart), in place of checkout's secure-checkout bar. */
	CheckoutNav?: Component<Record<string, never>>
	/**
	 * The composed home page (PageComposer, a home page the store built in the editor): the sections,
	 * the store's featured categories and products, whether it is the editor's preview, and the currency.
	 */
	Home?: Component<{ sections: ComposerSection[]; categories: GardenCategoryInput[]; fallback: Product[]; preview: boolean; currency: string }>
	/** The home page of a store that has not composed one (homepages.ts). */
	Homepage?: Component<ThemeHomepageProps>
	/** The listing's category row, in place of the subcategory row when the category has none. */
	CategoryRail?: Component<{ categories: GardenCategoryInput[] }>
	/** The product card in every grid, in place of core's (product-card.svelte). */
	ProductCard?: Component<{ product: Product; aspectRatio?: string; hideCartControls?: boolean }>
	/** The bag's heading, in place of the checkout steps and the hidden h1. `count`: pieces in the bag. */
	BagHeading?: Component<{ count: number }>
}

export type ThemeSlot = keyof ThemeComponents

export const THEME_SLOTS: readonly ThemeSlot[] = ['NotFound', 'Nav', 'Footer', 'CheckoutNav', 'Home', 'Homepage', 'CategoryRail', 'BagHeading', 'ProductCard']
