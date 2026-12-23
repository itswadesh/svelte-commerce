import type { Component } from 'svelte'
import type { HomepageModule } from '$lib/core/composables/index.js'
import type { Banner, Category, Product } from '$lib/core/types/index.js'
import type { ThemeHomepageContent } from './types.js'
import type { PageSection } from './default/page-inheritance.js'
import DefaultHomepage from './default/DefaultHomepage.svelte'

/**
 * The prop contract every theme homepage is rendered with by `src/routes/(www)/+page.svelte`.
 *
 * Themes are switchable at runtime, so the registry below is the single place where the
 * homepage slot is typed: a theme may consume any subset of this contract, but it can never
 * require something the homepage route does not pass. `themeContent` carries the theme-owned
 * static copy/assets; everything else is live commerce data from the API.
 */
export interface ThemeHomepageProps {
	themeContent: ThemeHomepageContent
	brandName: string
	themeDescription: string
	storeLogo?: string
	storeName?: string
	storeDescription?: string
	aspectWidth: string
	aspectHeight: string
	featuredCategories: Category[]
	featuredProducts: Product[]
	filterButtons: string[]
	homepageModule: HomepageModule
	loading?: boolean
	desktopBanners?: Banner[]
	tabletBanners?: Banner[]
	mobileBanners?: Banner[]
	/** The admin `home` page's banner sections — see ./default/page-inheritance.ts. */
	pageSections?: PageSection[]
	currencyCode?: string
}

/**
 * The homepage a theme without its own falls back to.
 *
 * Every other theme in `AVAILABLE_THEMES` (src/lib/theme/index.ts) is a theme package
 * (src/themes/<id>) whose `Homepage` part the homepage route draws first, loaded with the rest of
 * its parts before the page renders. A theme that ships a `layout` from the API is rendered by
 * `ThemeSections` instead — `noor` was the first to move — but it still has its own `Homepage`,
 * because a noor store with no layout payload once rendered the DEFAULT theme's editorial homepage
 * between the noor header and the noor footer. tests/theme-registry.test.ts holds every theme of
 * its own to having one, so no theme can fail open onto another theme's design.
 */
export const themeHomepages: Record<string, Component<ThemeHomepageProps>> = {
	default: DefaultHomepage
}
