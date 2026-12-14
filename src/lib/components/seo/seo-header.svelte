<script lang="ts">
	import { page } from '$app/state'
	import { cleanSchemaText, mediaUrl, siteOrigin } from './schema.js'

	// The app's own head tags. The vendored SeoHeader they replace always said og:type "website",
	// shipped an empty keywords tag, passed site-relative pictures through (which no social network
	// or chat app can fetch) and had no robots, locale or price tags, so product links shared on
	// WhatsApp or Facebook showed a bare card. Every page renders this one, so a fix here is a fix
	// everywhere.
	type Props = {
		metaTitle?: string
		metaDescription?: string
		metaKeywords?: string
		image?: string
		imageAlt?: string
		canonicalUrl?: string
		noindex?: boolean
		/** og:type. A product page also passes its price, which Facebook and Pinterest show. */
		type?: 'website' | 'product' | 'article'
		price?: number | string | null
		currency?: string
		/** A schema.org availability URL, as stockAvailabilityUrl returns. */
		availability?: string
	}
	const {
		metaTitle = '',
		metaDescription = '',
		metaKeywords = '',
		image = '',
		imageAlt = '',
		canonicalUrl = '',
		noindex = false,
		type = 'website',
		price = null,
		currency = '',
		availability = ''
	}: Props = $props()

	const store = $derived(page.data?.store)
	const storeName = $derived(store?.name || '')

	// CMS-authored titles arrive with stray wrapping quotes.
	const stripQuotes = (value: unknown) =>
		String(value ?? '')
			.trim()
			.replace(/^["']+|["']+$/g, '')
			.trim()
	const title = $derived(stripQuotes(metaTitle) || storeName)

	// A page with no description of its own (a category without SEO fields) says what it is and whose
	// it is, from its own title: "Sarees from Demo." A page with no title of its own (the home page)
	// falls back to the store's description, cleaned of the markup it is stored with. Never a made-up
	// promise such as free delivery, and never the bare store name. With no tag at all Lighthouse marked
	// every such category down (SEO 92, 2026-12-14).
	const named = $derived(storeName ? title.replace(` | ${storeName}`, '') : title)
	const sentence = $derived(storeName && named && named !== storeName ? `${named} from ${storeName}.` : '')
	const description = $derived(cleanSchemaText(metaDescription) || sentence || cleanSchemaText(store?.description) || '')

	// The default canonical is origin + pathname, which folds /products?page=7 into /products and
	// gets every deep listing page dropped as a duplicate of page 1. A paginated page keeps its own
	// `?page=N`; sort, filter and tracking parameters are still dropped. An explicit one still wins.
	const pageNumber = $derived(Math.floor(Number(page.url.searchParams.get('page'))) || 1)
	// On the store's one address (GoCommerce D535), not the one this request came in at: a store on
	// its own domain is also served at its shopnx.in address, and each copy naming itself canonical
	// got both indexed.
	const canonical = $derived(
		canonicalUrl || siteOrigin(store, page.url) + page.url.pathname + (pageNumber > 1 ? `?page=${pageNumber}` : '')
	)

	// A page without a picture of its own shares the store's logo or icon rather than a bare grey
	// card, and on a store with neither, the first product the page shows (a listing, the home page).
	// A page that shows none, such as a policy, still has nothing true to share and shares nothing.
	const firstListed = $derived.by(() => {
		const data = page.data as { products?: { data?: { thumbnail?: string }[] }; featuredProducts?: { thumbnail?: string }[] }
		return (data?.products?.data ?? data?.featuredProducts ?? [])[0]?.thumbnail
	})
	const imageUrl = $derived(mediaUrl(page.url.origin, image || store?.logo || store?.favicon || firstListed))

	// og:locale is language_TERRITORY ("en_IN"), from the store's language and country when both are known.
	const locale = $derived.by(() => {
		const language = String(store?.language || '').trim()
		if (/^[a-z]{2}[-_][A-Z]{2}$/.test(language)) return language.replace('-', '_')
		const country = String(store?.businessCountry || '')
			.trim()
			.toUpperCase()
		return /^[a-z]{2}$/.test(language) && /^[A-Z]{2}$/.test(country) ? `${language}_${country}` : ''
	})

	const OG_AVAILABILITY: Record<string, string> = {
		'https://schema.org/InStock': 'in stock',
		'https://schema.org/OutOfStock': 'out of stock',
		'https://schema.org/BackOrder': 'available for order',
		'https://schema.org/PreOrder': 'preorder'
	}
	const hasPrice = $derived(type === 'product' && price !== null && price !== '' && Number.isFinite(Number(price)) && !!currency)
</script>

<svelte:head>
	<title>{title}</title>
	{#if description}<meta name="description" content={description} />{/if}
	{#if metaKeywords}
		<meta name="keywords" content={metaKeywords} />
	{/if}
	<link rel="alternate" hreflang="en" href={canonical} />
	<link rel="alternate" hreflang="x-default" href={canonical} />
	{#if noindex}
		<meta name="robots" content="noindex, follow" />
	{:else}
		<link rel="canonical" href={canonical} />
		<!-- Only permissions, never "index": a page that adds its own noindex must not be contradicted. -->
		<meta name="robots" content="max-image-preview:large, max-snippet:-1, max-video-preview:-1" />
	{/if}

	<meta property="og:title" content={title} />
	{#if description}<meta property="og:description" content={description} />{/if}
	<meta property="og:url" content={canonical} />
	<meta property="og:site_name" content={storeName} />
	<meta property="og:type" content={type} />
	{#if locale}
		<meta property="og:locale" content={locale} />
	{/if}
	{#if imageUrl}
		<meta property="og:image" content={imageUrl} />
		<meta property="og:image:alt" content={imageAlt || title} />
	{/if}
	{#if hasPrice}
		<meta property="product:price:amount" content={String(Number(price))} />
		<meta property="product:price:currency" content={currency} />
		{#if OG_AVAILABILITY[availability]}
			<meta property="product:availability" content={OG_AVAILABILITY[availability]} />
		{/if}
	{/if}

	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content={title} />
	{#if description}<meta name="twitter:description" content={description} />{/if}
	{#if imageUrl}
		<meta name="twitter:image" content={imageUrl} />
		<meta name="twitter:image:alt" content={imageAlt || title} />
	{/if}
</svelte:head>
