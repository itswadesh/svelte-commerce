<script lang="ts">
	import { productHref } from '$lib/product/href'
	import { page as sveltePage } from '$app/state'
	import { fly } from '$lib/motion'
	import { X } from '@lucide/svelte'
	import { withBanners } from '$lib/composer/banner-sections.js'
	import { Button } from '$lib/components/ui/button'
	import SeoHeader from '$lib/components/seo/seo-header.svelte'
	import ShowcaseVideos from '$lib/components/showcases/showcase-videos.svelte'
	import StructuredData from '$lib/components/seo/structured-data.svelte'
	import ProductListSchema from '$lib/components/seo/product-list-schema.svelte'
	import { cleanSchemaText } from '$lib/components/seo/schema.js'
	import { HomepageModule } from '$lib/core/composables/index.js'
	import { setCollectionState } from '$lib/core/stores/collection.svelte.js'
	import { timestampToAgo } from '$lib/core/utils/index.js'
	import { resolveThemeContent } from '$lib/theme/index.js'
	import { themeHomepages } from '$lib/theme/homepages.js'
	import ThemeSections from '$lib/theme/ThemeSections.svelte'
	import ProductCard from '$lib/components/product-catalogue/product-card.svelte'
	import HomeComposer from '$lib/composer/HomeComposer.svelte'
	import CategoryRow from '$lib/components/home/category-row.svelte'

	let { data } = $props()

	// `url.origin` already carries the scheme — prefixing it with another `https://` produced
	// `https://https://example.com` and broke the WebSite -> Organization @id join.
	const origin = $derived(sveltePage.url.origin)
	const [aspectWidth, aspectHeight] = $derived(data?.store?.productImageAspectRatio?.split(':') || ['1', '1'])

	setCollectionState()

	interface ExtendedPage {
		metaTitle?: string
		metaDescription?: string
		metaKeywords?: string
		logo?: string
		desktopBanners?: any[]
		tabletBanners?: any[]
		mobileBanners?: any[]
		sections?: any[]
	}

	const page = (data?.page || {}) as ExtendedPage
	// HomepageModule fetches the featured products, trending products and featured categories again
	// in the browser — lists the server load already rendered — and only then shows the
	// recent-purchase popup. So it is made only for a store that has the popup on; every other store
	// gets the same fields at rest and the page renders the server's lists without another request.
	const homepageModule: HomepageModule = data?.store?.plugins?.recentPurchasePopup?.active
		? new HomepageModule()
		: ({ featuredProducts: [], featuredCategories: [], loading: false, loadingFeaturedProducts: false, showRecentOrderPopup: false, selectedRecentOrder: null } as unknown as HomepageModule)
	const activeTheme = $derived(data?.theme?.name || 'default')
	const ThemeHomepage = $derived(data?.themeParts?.Homepage || themeHomepages[activeTheme] || themeHomepages['default'])
	// Hardcoded theme content, with the store's admin-provided themeContent (store.theme.content)
	// merged over it section by section (falls back to the theme defaults for anything unset).
	const themeContent = $derived(resolveThemeContent(activeTheme, data?.store))
	// The store's own name wins; a theme's brandName is demo copy for previewing the theme.
	const brandName = $derived(data?.store?.name || themeContent.brandName || 'Store')
	const themeDescription = $derived(themeContent.description || page?.metaDescription || '')

	// Server data first, module second. `+page.server.ts` fetches both so they are in the SSR HTML;
	// where it exists, HomepageModule then populates its own copies on the client and takes over once it has them
	// (it owns the load-more accumulator, so its list grows past this first page).
	const featuredCategories = $derived(
		homepageModule.featuredCategories?.length ? homepageModule.featuredCategories : (data?.featuredCategories ?? [])
	)
	const featuredProducts = $derived(homepageModule.featuredProducts?.length ? homepageModule.featuredProducts : (data?.featuredProducts ?? []))

	// Only "loading" when there is nothing to show. The module starts with loading=true and only
	// settles on the client, so passing it straight through made the server render eight skeleton
	// cards over products the load function had already fetched: every visitor watched a swap, the
	// swap shifted layout, and a crawler that runs no scripts found no product links on the
	// storefront's highest-authority page.
	const listLoading = $derived(homepageModule.loading && !featuredProducts.length)

	// Section-driven themes ship their homepage as data (`themeLayout` from the API) and are
	// rendered with the shared section library. Themes that still have a bespoke component fall
	// back to it, so both kinds work side by side while themes are migrated.
	const themeLayout = $derived(data?.store?.themeLayout)
	// The page the merchant composed in the panel wins over both; without one, everything below
	// renders exactly as it did before the composer existed.
	const composedLayout = $derived(withBanners(data?.layout, page, data?.bannerShape))
	const sectionContext = $derived({
		content: themeContent,
		brandName,
		currencyCode: data?.store?.currency?.code,
		aspectWidth,
		aspectHeight,
		featuredProducts,
		featuredCategories,
		loading: listLoading,
		ProductCard
	})
	const filterButtons = $derived([
		'All',
		...featuredCategories
			.map((category: any) => category?.name || category?.title)
			.filter(Boolean)
			.slice(0, 6)
	])

	// Organization JSON-LD, built here rather than via GoogleStructuredDataOrganization, whose
	// prop defaults hardcode `@type: ['Organization','JewelryStore']` and `priceRange: '$$$'` —
	// wrong for every non-jewellery store deployed from this white-label template, and not
	// overridable by passing `undefined` (that just re-selects the default).
	const organizationSchema = $derived.by(() => {
		const store = data?.store
		const social = store?.socialSharing?.active
			? (Object.values(store?.socialSharing || {}).filter((link: any) => typeof link === 'string' && link.startsWith('http')) as string[])
			: []
		if (!social.length) {
			const plugin = store?.plugins?.socialSharingButtons || {}
			for (const key in plugin) {
				if (key !== 'active' && plugin[key]) social.push(plugin[key])
			}
		}

		const description = cleanSchemaText(themeDescription || store?.description)
		const logo = data?.store?.logo
		const telephone = store?.contact?.phone || store?.businessPhone
		const email = store?.contact?.email || store?.businessEmail

		return {
			'@context': 'https://schema.org',
			// The store declares its own entity type; anything else would be a guess.
			'@type': store?.schemaType || 'Organization',
			'@id': `${origin}/#organization`,
			name: brandName,
			url: origin,
			...(logo ? { logo, image: logo } : {}),
			...(description ? { description } : {}),
			...(store?.priceRange ? { priceRange: store.priceRange } : {}),
			address: store?.address
				? {
						'@type': 'PostalAddress',
						streetAddress: store?.address?.street,
						addressLocality: store?.address?.city,
						addressRegion: store?.address?.state,
						postalCode: store?.address?.pincode,
						addressCountry: store?.address?.country
					}
				: {
						'@type': 'PostalAddress',
						streetAddress: store?.address_1,
						addressLocality: store?.city,
						addressRegion: store?.state,
						postalCode: store?.zip,
						addressCountry: store?.country?.iso2
					},
			// StructuredData drops the empty fields; a contact point with neither a phone nor an email
			// would still say "customer service" about nothing, so it goes too.
			...(telephone || email ? { contactPoint: { '@type': 'ContactPoint', telephone, email, contactType: 'customer service' } } : {}),
			legalName: store?.businessLegalName,
			sameAs: social
		}
	})

	// WebSite JSON-LD. The SearchAction target has to be the URL the site's own search box submits
	// to, and that is `/products?search=`. It used to publish `${origin}/{search_term_string}` on
	// the reasoning that a bare slug was the canonical term route, but that route resolves a
	// category or a product and 404s for everything else, so the markup advertised a search
	// endpoint that answered almost no query.
	//
	// robots.txt disallows `/*?*search=` on purpose, to keep an unbounded set of query URLs out of
	// the index. That means this entry point is unlikely to earn a sitelinks search box, which is
	// the honest trade: describing the search a shopper can actually perform beats describing one
	// that does not work.
	const websiteSchema = $derived.by(() => {
		const description = cleanSchemaText(data?.store?.description)
		return {
			'@context': 'https://schema.org',
			'@type': 'WebSite',
			name: data?.store?.name,
			...(description ? { description } : {}),
			url: origin,
			publisher: { '@id': `${origin}/#organization` },
			potentialAction: {
				'@type': 'SearchAction',
				target: {
					'@type': 'EntryPoint',
					urlTemplate: `${origin}/products?search={search_term_string}`
				},
				'query-input': 'required name=search_term_string'
			}
		}
	})
</script>

<!-- Server-rendered: `+page.server.ts` loads featuredProducts, so this ItemList is populated in the SSR
     HTML rather than appearing only after hydration. -->
<ProductListSchema products={featuredProducts} />

<StructuredData schema={organizationSchema} />

<StructuredData schema={websiteSchema} />

<SeoHeader
	metaTitle={themeContent.seoTitle || page?.metaTitle || brandName}
	metaDescription={themeContent.seoDescription || themeDescription}
	metaKeywords={page?.metaKeywords}
	image={themeContent.seoImage || page?.logo || data?.store?.logo}
/>

<!-- A draft seen through a preview key is for the merchant, never for a search engine. -->
<svelte:head>
	{#if composedLayout?.preview}
		<meta name="robots" content="noindex, nofollow" />
	{/if}
</svelte:head>

<!-- D414: first on the home page, above every theme's sections, when the store switched it on. The
     server's list, so the row is there on first paint. -->
{#if data?.store?.plugins?.categoryRow?.active}
	<CategoryRow categories={data?.featuredCategories} />
{/if}

{#if composedLayout?.sections?.length || composedLayout?.preview}
	<HomeComposer layout={composedLayout} {brandName} aspectRatio="{aspectWidth} / {aspectHeight}" editorOrigin={data?.editorOrigin ?? null} />
{:else if activeTheme !== 'aurum' && themeLayout?.sections?.length}
	<ThemeSections layout={themeLayout} ctx={sectionContext} />
{:else}
	<svelte:component
		this={ThemeHomepage}
		{themeContent}
		{brandName}
		{themeDescription}
		storeLogo={data?.store?.logo}
		storeName={data?.store?.name}
		storeDescription={data?.store?.description}
		{aspectWidth}
		{aspectHeight}
		{featuredCategories}
		{featuredProducts}
		{filterButtons}
		{homepageModule}
		loading={listLoading}
		desktopBanners={page?.desktopBanners}
		tabletBanners={page?.tabletBanners}
		mobileBanners={page?.mobileBanners}
		pageSections={page?.sections}
		currencyCode={data?.store?.currency?.code}
	/>
{/if}

<div class="page-width my-8">
	<ShowcaseVideos place={{ on: 'home' }} />
</div>

<!-- The theme owns the homepage design, so the admin `home` page record never replaces a section.
     The editorial theme inherits two things from it and only when the merchant has filled them in:
     the banner slider (into the hero) and the banner sections (as tile bands) — see
     $lib/theme/default/page-inheritance.ts. Both are switchable per device on the admin Theme page.
     The typed block designer (page.layouts) still has no storefront renderer. -->

{#if homepageModule.showRecentOrderPopup}
	<div transition:fly={{ x: 24 }} class="fixed bottom-20 right-4 z-50">
		<div class="flex max-w-[320px] gap-3 border border-l-4 border-primary bg-card p-3.5">
			<a href={productHref(homepageModule.selectedRecentOrder?.slug || '')} class="flex gap-3 text-foreground">
				<img
					src={homepageModule.selectedRecentOrder?.image || homepageModule.selectedRecentOrder?.img || homepageModule.selectedRecentOrder?.thumbnail}
					alt={homepageModule.selectedRecentOrder?.title || 'Product'}
					class="h-[58px] w-[58px] object-cover"
					data-vt-product-media={homepageModule.selectedRecentOrder?.slug || undefined}
				/>
				<div>
					<p class="text-xs text-muted-foreground">
						{homepageModule.selectedRecentOrder?.first_name || 'Someone'} from {homepageModule.selectedRecentOrder?.city || 'nearby'}
					</p>
					<strong class="block text-sm text-primary">{homepageModule.selectedRecentOrder?.title || 'a menu item'}</strong>
					<span class="text-xs text-muted-foreground">
						{timestampToAgo(homepageModule.selectedRecentOrder?.created_at || homepageModule.selectedRecentOrder?.createdAt || '')}
					</span>
				</div>
			</a>
			<Button
				variant="ghost"
				size="icon"
				class="h-7 w-7 self-start"
				onclick={() => (homepageModule.showRecentOrderPopup = false)}
				aria-label="Close recent order"
			>
				<X class="h-4 w-4" />
			</Button>
		</div>
	</div>
{/if}
