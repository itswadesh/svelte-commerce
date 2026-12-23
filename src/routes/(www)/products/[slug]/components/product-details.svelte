<script lang="ts">
	import DetailTools from '$lib/theme/aurum/DetailTools.svelte'
	import LoginModal from '$lib/components/auth/login-modal.svelte'
	import { forgetAbandonedWishlistTap } from '$lib/components/auth/forget-abandoned-wishlist.svelte.js'
	import EnquiryModal from '$lib/core/components/plugins/enquiry-modal.svelte'
	import SeoHeader from '$lib/components/seo/seo-header.svelte'
	import StructuredData from '$lib/components/seo/structured-data.svelte'
	import { breadcrumbList, mediaUrl, productGroupId, schemaName, stockAvailabilityUrl, variantName, productWeight } from '$lib/components/seo/schema.js'
	import { RETURN_WINDOW_DAYS } from '$lib/config/policy'
	import PincodeCheck from '$lib/components/product-catalogue/pincode-check.svelte'
	import DeliveryCheck from '$lib/components/product-catalogue/delivery-check.svelte'
	import { addressService } from '$lib/core/services'
	import Breadcrumb from '$lib/components/ui/breadcrumb.svelte'
	import PolicyLink from '$lib/components/common/policy-link.svelte'
	import { isCmsPageResolvable } from '$lib/components/common/cms-pages.js'
	import { useProductState } from '$lib/core/composables/index.js'
	import { Banknote, Download, RotateCcw, Truck } from '@lucide/svelte'
	import ProductAggregation from './product-aggregation.svelte'
	import ProductAvailability from './product-availability.svelte'
	import ProductCartAndWishlistButtons from './product-cart-and-wishlist-buttons.svelte'
	import ProductDescription from './product-description.svelte'
	import ProductGallerySection from './product-gallery-section.svelte'
	import ProductMetaDataSection from './product-meta-data-section.svelte'
	import ProductPricing from './product-pricing.svelte'
	import ProductReviewsSection from './product-reviews-section.svelte'
	import ShowcaseVideos from '$lib/components/showcases/showcase-videos.svelte'
	import ProductSpecifications from './product-specifications.svelte'
	import ProductTags from './product-tags.svelte'
	import ProductTitleSection from './product-title-section.svelte'
	import ProductVariation from './product-variation.svelte'
	import { mixVariants } from '$lib/utils/qty'
	import PackPicker from './pack-picker.svelte'
	import QuantityPrices from './quantity-prices.svelte'
	import RelatedProducts from './related-products.svelte'
	import CompleteTheSet from './complete-the-set.svelte'
	import ProductOrderFile from '$lib/components/order-files/product-order-file.svelte'
	import BookingPicker from '$lib/components/product/booking-picker.svelte'
	import { isBookable } from '$lib/product/booking-pick.svelte'
	import RentalPicker from '$lib/components/product/rental-picker.svelte'
	import { isRental } from '$lib/product/rental-pick.svelte'
	import DeliveryPlanForm from '$lib/components/product/delivery-plan-form.svelte'
	import OtherColours from './other-colours.svelte'
	import CrossSells from './cross-sells.svelte'
	import ProductProof from './product-proof.svelte'
	import ProductHighlights from './product-highlights.svelte'
	import ProductDates from './product-dates.svelte'
	import ProductSections from './product-sections.svelte'
	import StoreCheck from './store-check.svelte'
	import OrderTrustBadges from '$lib/core/components/plugins/order-trust-badges.svelte'
	import ProductOffers from './product-offers.svelte'
	import { page } from '$app/state'
	import { invalidate } from '$app/navigation'
	import { Button } from '$lib/components/ui/button/index.js'
	import { fly, prefersReducedMotion } from '$lib/motion'
	import { untrack } from 'svelte'
	import { browser } from '$app/environment'
	import PageComposer from '$lib/composer/PageComposer.svelte'
	import { LAYOUT_DEPENDENCY } from '$lib/composer/editor-bridge.js'
	import { rememberPreview } from '$lib/composer/page-layout.js'
	import { text, type ComposerLayout, type ComposerSection } from '$lib/composer/helpers.js'
	import { themeOptions } from '$lib/composer/theme-options.js'
	import { sizeChoice, sizeOf, sizeOptionOf, withoutSize } from '$lib/product/size-choice.svelte'
	import { CONDITION_SCHEMA, conditionOf } from '$lib/product/condition'

	const productState = useProductState()
	forgetAbandonedWishlistTap(() => productState.showLoginModal)
	const data = $derived(page.data)
	// The shop's product page template (GoCommerce D128): its sections around this page's core. Null
	// — no template published, the editor off, an older connector — draws the page exactly as before.
	const template = $derived((data?.layout as ComposerLayout | null | undefined) ?? null)
	// A preview opened here keeps its key for the tab before anything rewrites the address (see
	// rememberPreview): the product composable swaps the query for ?variant_id=… as it opens.
	if (browser) {
		untrack(() => data?.previewKey && rememberPreview('product', data.previewKey, data.editorOrigin ?? null))
	}
	const [aspectWidth, aspectHeight] = $derived(data?.store?.productImageAspectRatio?.split(':') || ['1', '1'])
	const options = $derived(themeOptions(data?.themeSettings))
	// A product delivered as files once paid (GoCommerce D254): nothing is posted, so there is no
	// delivery to check and no shipping policy to point at. Null for everything else, and from a
	// connector or store without downloads.
	const digital = $derived<{ files: number; formats: string[] } | null>(data?.product?.digital ?? null)
	const showPincodeCheck = $derived(options.pdp_delivery_check && productState.wareHousePluginEnabled && productState.isIndianPincodesPluginEnabled)
	// GoCommerce answers the same question from the store's own delivery zones (D286): shown when the
	// connector can ask it, so a Litekart store keeps the warehouse check above and nothing else.
	const showDeliveryCheck = $derived(
		!digital &&
			!showPincodeCheck &&
			options.pdp_delivery_check &&
			typeof (addressService as unknown as { checkDelivery?: unknown }).checkDelivery === 'function'
	)

	// Delivery and returns are stated only where the merchant has actually published the policy.
	// The commented-out fallbacks this replaces promised free delivery over ₹999 and a 7-day
	// return window on every store in every currency; `cmsPages` is the list the root layout
	// resolved from the backend, so an unpublished policy is simply not offered.
	const publishedCmsPages = $derived<string[]>(data?.cmsPages ?? [])
	// Under any of the page's names, as the footer links them: GoCommerce publishes `shipping` and
	// `returns`, so asking for the long names alone hid both lines on every one of its stores.
	const hasShippingPolicy = $derived(isCmsPageResolvable('/shipping-policy', publishedCmsPages))
	const hasRefundPolicy = $derived(isCmsPageResolvable('/refund-policy', publishedCmsPages))
	// The schema's return window is src/lib/config/policy.ts's constant, and it is stated only beside
	// a page under the long name it was written for. A GoCommerce store's `returns` page starts as a
	// sample that names no window (GoCommerce ext/cms/samples.go), so no store record backs a number
	// for it; the visible line links the store's own page instead.
	const statesReturnWindow = $derived(publishedCmsPages.includes('refund-policy'))
	// From the payment methods the store has switched on (+page.ts).
	// The store takes COD and has not hidden the line (D398); COD stays at checkout either way.
	const cod = $derived(data?.cod === true && options.pdp_cod_line)

	// The sticky purchase bar on a phone, there from the start and all the way down, beside the page's
	// the page's own Add to bag hidden while it shows (owner, 2026-12-09: "do it the Bewakoof way"). Not on a wider screen, where
	// the buy box sits beside the pictures.
	let isCompactViewport = $state(false)

	$effect(() => {
		const mq = window.matchMedia('(max-width: 639px)')
		const sync = () => (isCompactViewport = mq.matches)
		sync()
		mq.addEventListener('change', sync)
		return () => mq.removeEventListener('change', sync)
	})

	// Size is the shopper's pick, never the first variant's (size-choice.svelte.ts). Until a size pill
	// is pressed the selected variant is held without its size, so no pill shows pressed and Add to
	// bag asks for one. The composable re-selects the full variant after every navigation, so this
	// runs whenever the selection changes. A press is read from the click itself, not from the
	// selection changing: the shopper may want the very size the composable had picked.
	const sizeOption = $derived(sizeOptionOf(data?.product))
	$effect(() => {
		const variant = productState.selectedVariant
		if (!sizeOption || sizeChoice.productId === String(data?.product?.id) || !sizeOf(variant, sizeOption)) return
		productState.selectedVariant = withoutSize(variant, sizeOption)
	})
	let variationEl = $state<HTMLElement | null>(null)
	$effect(() => {
		const el = variationEl
		const option = sizeOption
		if (!el || !option) return
		const pressed = (event: Event) => {
			const target = event.target as HTMLElement | null
			const pill = target?.closest('button:not(:disabled)')
			if (pill && pill.closest('[role="group"]')?.getAttribute('aria-label') === option.title) sizeChoice.productId = String(data?.product?.id)
		}
		el.addEventListener('click', pressed)
		return () => el.removeEventListener('click', pressed)
	})

	const showStickyBar = $derived(options.pdp_sticky_buy && isCompactViewport)

	// A fixed layer covers whatever is under it, and at the foot of the page that is the footer.
	// The document gets exactly the bar's own height back as padding for as long as it is on
	// screen, measured rather than guessed so the reserve always matches.
	let stickyBarEl = $state<HTMLElement | null>(null)

	$effect(() => {
		const el = stickyBarEl
		if (!showStickyBar || !el) return
		const previous = document.body.style.paddingBottom
		document.body.style.paddingBottom = `${el.offsetHeight}px`
		// The floating chat and WhatsApp buttons read this to sit above the bar rather than under it.
		document.documentElement.style.setProperty('--pdp-bar-space', `${el.offsetHeight}px`)
		return () => {
			document.body.style.paddingBottom = previous
			document.documentElement.style.removeProperty('--pdp-bar-space')
		}
	})

	/** Strip HTML tags and collapse whitespace; returns '' for placeholder-only values like "-". */
	const cleanHtmlText = (value: string | null | undefined): string => {
		const text = String(value ?? '')
			.replace(/<[^>]*>/g, ' ')
			.replace(/\s+/g, ' ')
			.trim()
		return /^[\s\-–—._,]*$/.test(text) ? '' : text
	}

	const storeName = $derived(data?.store?.name || '')

	// This is a white-label template: the merchant's own name comes from store settings, and no
	// delivery/returns promise is made on their behalf unless their own copy says so.
	const metaTitle = $derived(data?.product?.metaTitle || [data?.product?.title, storeName].filter(Boolean).join(' | '))

	// Feed data sometimes carries placeholder descriptions ("-"); never surface them in meta tags.
	// When a product has no copy of its own, fall through to SeoHeader's store-level default
	// rather than repeating one boilerplate sentence across the whole catalogue.
	const metaDescription = $derived.by(() => {
		const provided = cleanHtmlText(data?.product?.metaDescription)
		if (provided) return provided
		const description = cleanHtmlText(data?.product?.description)
		if (data?.product?.title && description) {
			return `${data.product.title}. ${description}`.slice(0, 300).trim()
		}
		return ''
	})

	// GA4 view_item — fires once per product (also on client-side navigation). Calls window.gtag,
	// which app.html always defines; ad-tags.ts hands it on to the store's tags where the cookie
	// choice allows.
	const trackViewItem = (p: Record<string, any>, currency?: string) => {
		if (typeof window === 'undefined') return
		const g = (window as any).gtag
		if (typeof g !== 'function') return
		try {
			g('event', 'view_item', {
				currency,
				value: p?.price,
				items: [
					{
						item_id: p?.sku ?? p?.id,
						item_name: p?.title ?? p?.name,
						item_brand: p?.brandName ?? p?.brand?.name,
						item_category: p?.category?.name ?? p?.category,
						price: p?.price,
						quantity: 1,
						...(currency ? { currency } : {})
					}
				]
			})
		} catch {
			/* never let analytics break the app */
		}
	}

	let lastViewedProductId = ''
	$effect(() => {
		const p = page.data.product
		if (p?.id && p.id !== lastViewedProductId) {
			lastViewedProductId = p.id
			trackViewItem(p, page.data.store?.currency?.code)
		}
	})

	const priceValidUntil = new Date(Date.now() + 100 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]

	/*
	 * Structured data, derived from the load data alone so it is in the server-rendered HTML.
	 * `productState.structuredData` is assembled inside a `$effect` in the core composable, and
	 * `$effect` never runs during SSR, so it cannot be the source.
	 */
	const productUrl = $derived(page.url.origin + page.url.pathname)
	const currencyCode = $derived(data?.store?.currency?.code)

	// The gallery field mixes images and videos (YouTube or Vimeo links, hosted video files). Schema
	// `image` must list image files only; the videos get their own VideoObject below.
	const EMBED_URL = /youtube\.com|youtu\.be|vimeo\.com/i
	const VIDEO_FILE = /\.(mp4|webm|mov|m4v|ogv)(\?|#|$)/i
	// The connector's own list of videos (GoCommerce D134) wins over guessing from the address.
	const knownVideos = $derived(new Set<string>(Array.isArray(data?.product?.videos) ? data.product.videos : []))
	const isVideo = (url: string) => knownVideos.has(url) || VIDEO_FILE.test(url) || EMBED_URL.test(url)
	const splitMedia = (value: unknown): string[] =>
		String(value || '')
			.split(',')
			.map((m) => m.trim())
			.filter(Boolean)
	const productMedia = $derived(splitMedia(data?.product?.images))
	// Full addresses: Google reads a schema image only from one, and some backends store site-relative paths.
	const productImages = $derived.by(() => {
		const images = productMedia.filter((m) => !isVideo(m))
		return (images.length ? images : [data?.product?.thumbnail]).map((m) => mediaUrl(page.url.origin, m)).filter(Boolean)
	})
	const productVideos = $derived([...new Set(productMedia.filter(isVideo))])

	// Destinations and rates come from the store's own shipping zones, so the markup states what
	// checkout charges. A zone counts only when it and one of its rates are active and it names at
	// least one country.
	const shippingZones = $derived<{ rate: any; countries: string[] }[]>(
		(data?.store?.shippingZones || []).flatMap((zone: any) => {
			const rate = zone?.active ? zone.shippingRates?.find((r: any) => r?.active) : null
			const countries: string[] = (zone?.countries || []).map((c: any) => c?.countryCode).filter(Boolean)
			return rate && countries.length ? [{ rate, countries }] : []
		})
	)
	const shippingCountries = $derived([...new Set(shippingZones.flatMap((zone) => zone.countries))])
	const shippingDetails = $derived(
		shippingZones.map(({ rate, countries }) => ({
			'@type': 'OfferShippingDetails',
			shippingDestination: countries.map((addressCountry) => ({ '@type': 'DefinedRegion', addressCountry })),
			// Only a rate that does not depend on the cart (its weight, its value, a free-shipping
			// threshold) can be stated for one product; any other rate is left out.
			...(!Number(rate.ratePerWeight) && !Number(rate.ratePerPrice) && !Number(rate.freeShippingThreshold)
				? {
						shippingRate: {
							'@type': 'MonetaryAmount',
							value: Number(rate.baseRate || 0) + Number(rate.handlingFee || 0),
							currency: currencyCode
						}
					}
				: {}),
			// The rate carries its transit estimate; the store records no handling time, so none is stated.
			...(rate.estimatedMinDays != null && rate.estimatedMaxDays != null
				? {
						deliveryTime: {
							'@type': 'ShippingDeliveryTime',
							transitTime: {
								'@type': 'QuantitativeValue',
								minValue: Number(rate.estimatedMinDays),
								maxValue: Number(rate.estimatedMaxDays),
								unitCode: 'DAY'
							}
						}
					}
				: {})
		}))
	)

	// Stated only beside a `refund-policy` page (statesReturnWindow above); the window comes from
	// src/lib/config/policy.ts.
	const returnPolicy = $derived(
		statesReturnWindow
			? {
					'@type': 'MerchantReturnPolicy',
					applicableCountry: shippingCountries.length ? shippingCountries : data?.store?.country?.iso2,
					returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
					merchantReturnDays: RETURN_WINDOW_DAYS,
					merchantReturnLink: `${page.url.origin}/refund-policy`
				}
			: undefined
	)

	// Shipping and returns the API carries for the product itself win over the store-level ones.
	const offerFor = (item: { url: string; price?: number; availability: string }) => {
		const p = data?.product
		const shipping = p?.shippingDetails
			? { '@type': 'OfferShippingDetails', ...p.shippingDetails }
			: shippingDetails.length
				? shippingDetails
				: undefined
		const returns = p?.hasMerchantReturnPolicy ? { '@type': 'MerchantReturnPolicy', ...returnPolicy, ...p.hasMerchantReturnPolicy } : returnPolicy
		return {
			'@type': 'Offer',
			url: item.url,
			priceCurrency: currencyCode,
			price: item.price,
			availability: item.availability,
			priceValidUntil,
			itemCondition: CONDITION_SCHEMA[conditionOf(p)],
			...(shipping ? { shippingDetails: shipping } : {}),
			...(returns ? { hasMerchantReturnPolicy: returns } : {})
		}
	}

	// Variant axes, limited to the ones Google accepts in variesBy, and only when the product's
	// options actually name one.
	type Axis = 'size' | 'color' | 'material'
	const AXES: [RegExp, Axis][] = [
		[/size/i, 'size'],
		[/colou?r/i, 'color'],
		[/metal|material/i, 'material']
	]
	const axisOf = (name: unknown) => AXES.find(([re]) => re.test(String(name ?? '')))?.[1]
	const optionAxes = $derived<(readonly [string, Axis])[]>(
		(data?.product?.options || []).flatMap((option: any) => {
			const axis = axisOf(option?.title)
			return axis ? [[option.id, axis] as const] : []
		})
	)

	// A product with more than one real variant is a ProductGroup. Its ID stays the same whichever
	// variant is selected (productGroupId). Each variant carries its own name, SKU, URL, image and
	// offer, with availability from the same rule as the Add to bag button.
	const productGroup = $derived.by(() => {
		const p = data?.product
		const variants = (p?.variants || []).filter((v: any) => v?.id && v.title && v.title !== 'default')
		const groupId = productGroupId(p)
		if (!groupId || variants.length < 2) return null
		return {
			productGroupID: String(groupId),
			...(optionAxes.length ? { variesBy: [...new Set(optionAxes.map(([, axis]) => `https://schema.org/${axis}`))] } : {}),
			hasVariant: variants.map((v: any) => {
				const url = `${productUrl}?variant_id=${v.id}`
				const image = mediaUrl(page.url.origin, v.thumbnail || v.img || splitMedia(v.images).find((m) => !isVideo(m)))
				const axes = Object.fromEntries(
					optionAxes.flatMap(([optionId, axis]) => {
						const value = v.options?.find((o: any) => o?.optionId === optionId)?.value
						return value ? [[axis, value]] : []
					})
				)
				return {
					'@type': 'Product',
					name: schemaName(variantName(p.title, v.title)),
					...(v.sku ? { sku: String(v.sku) } : {}),
					...(v.barcode ? { gtin13: String(v.barcode) } : {}),
					image: image || productImages,
					...axes,
					url,
					offers: offerFor({ url, price: v.price ?? p.price, availability: stockAvailabilityUrl(v) })
				}
			})
		}
	})

	const productSchema = $derived.by(() => {
		const p = data?.product
		if (!p) return ''

		const ratings: any[] = p.ratings ?? []
		const scored = ratings.filter((r: any) => Number(r?.rating) > 0)
		const reviewCount = Number(p.reviewCount) || scored.length
		const ratingValue =
			Number(p.rating) || (scored.length ? Math.round((scored.reduce((a: number, r: any) => a + Number(r.rating), 0) / scored.length) * 10) / 10 : 0)

		// Google wants a description on every product; the meta description, then the title, stand in.
		const description = cleanHtmlText(p.description) || cleanHtmlText(p.metaDescription) || cleanHtmlText(p.title)
		const brandName = p.brandName || storeName
		const category = p.category?.name || (typeof p.category === 'string' ? p.category : '')
		const weight = productWeight(p, data?.store?.weight_unit)

		return {
			'@context': 'https://schema.org/',
			'@type': productGroup ? 'ProductGroup' : 'Product',
			'@id': `${productUrl}#product`,
			name: schemaName(p.title),
			image: productImages,
			url: productUrl,
			...(description ? { description } : {}),
			...(category ? { category } : {}),
			...(weight ? { weight } : {}),
			...(brandName ? { brand: { '@type': 'Brand', name: brandName } } : {}),
			// Never fabricate stars: an aggregateRating is emitted only when there is a real one.
			...(reviewCount > 0 && ratingValue > 0
				? {
						aggregateRating: {
							'@type': 'AggregateRating',
							ratingValue,
							reviewCount,
							ratingCount: reviewCount
						}
					}
				: {}),
			...(scored.length
				? {
						review: scored.map((r: any) => ({
							'@type': 'Review',
							...(r?.name ? { author: { '@type': 'Person', name: r.name } } : {}),
							...(r?.createdAt ? { datePublished: r.createdAt } : {}),
							...(cleanHtmlText(r?.review) ? { reviewBody: cleanHtmlText(r.review) } : {}),
							reviewRating: {
								'@type': 'Rating',
								ratingValue: Number(r.rating),
								bestRating: 5,
								worstRating: 1
							}
						}))
					}
				: {}),
			...(productGroup ?? {
				...(p.sku ? { sku: p.sku } : {}),
				...(p.barcode ? { gtin13: String(p.barcode) } : {}),
				offers: offerFor({ url: productUrl, price: p.price, availability: stockAvailabilityUrl(p) })
			})
		}
	})

	// The catalogue keeps no per-video date, so the product's creation date is the only real upload
	// date a video can carry; without one no VideoObject is emitted.
	const videoSchemas = $derived(
		data?.product?.createdAt
			? productVideos.map((videoUrl) => ({
					'@context': 'https://schema.org',
					'@type': 'VideoObject',
					name: data.product.title,
					description: cleanHtmlText(data.product.description) || data.product.title,
					thumbnailUrl: mediaUrl(page.url.origin, data.product.thumbnail),
					uploadDate: data.product.createdAt,
					...(EMBED_URL.test(videoUrl) ? { embedUrl: videoUrl } : { contentUrl: mediaUrl(page.url.origin, videoUrl) })
				}))
			: []
	)
</script>

<SeoHeader
	{metaTitle}
	{metaDescription}
	metaKeywords={data?.product?.keywords || ''}
	image={data?.product?.thumbnail || productImages[0] || ''}
	imageAlt={data?.product?.title || ''}
	type="product"
	price={data?.product?.price}
	currency={currencyCode}
	availability={data?.product ? stockAvailabilityUrl(data.product) : ''}
/>

<StructuredData schema={productSchema} />

<!-- Home and the category trail, as the visible breadcrumb reads, then the product itself. -->
<StructuredData
	schema={breadcrumbList(
		page.url.origin,
		'Home',
		data?.product?.categoryHierarchy || [],
		data?.product?.title ? { name: data.product.title, url: productUrl } : undefined
	)}
/>

{#each videoSchemas as videoSchema}
	<StructuredData schema={videoSchema} />
{/each}

<!-- <ProductRenderer bind:data>
{#snippet content(productState)} -->
<!-- A template's draft seen through a preview key is for the merchant, never for a search engine. -->
<svelte:head>
	{#if template?.preview}
		<meta name="robots" content="noindex, nofollow" />
	{/if}
</svelte:head>

{#snippet breadcrumbs()}
	<div class="intra-pt page-width hidden md:block">
		<Breadcrumb categoryHierarchy={data?.product?.categoryHierarchy} />
	</div>
{/snippet}

<!-- The page's core: the gallery and the buy box. With a template it is one section among the
     shop's, wherever the shop put it; without one it opens the page as it always has. -->
{#snippet core()}
	{#if !data?.product && !productState.isLoading}
		<div class="flex h-80 flex-col items-center justify-center gap-3">
			<h2 class="page-heading edp-empty-title">Product not found</h2>
			<a href="/products" class="edp-empty-link text-sm font-bold text-primary underline underline-offset-4">Browse all products</a>
		</div>
	{:else}
		{#if data?.theme?.name === 'aurum'}
			<DetailTools />
		{/if}
		<div class="inter-gap edp-grid relative grid grid-cols-1 items-start lg:grid-cols-2" data-testid="product-detail">
			<div class="col-span-1 sm:mt-0">
				<ProductGallerySection />
			</div>

			<div class="edp-crumbs-phone block md:hidden">
				<Breadcrumb categoryHierarchy={data?.product?.categoryHierarchy} />
			</div>

			<div class="intra-gap edp-buybox top-28 mx-0 flex flex-col lg:pl-6">
				<ProductTitleSection product={data?.product} />

				<ProductPricing />

				<!-- How many have sold and the free gift note (GoCommerce D134), under the price. -->
				<ProductProof />

				<!-- Manufacturing and expiry months (GoCommerce D542); nothing when the shop left them blank. -->
				<ProductDates />

				<ProductAvailability />

				<ProductAggregation />

				<!-- Other colours sold as products of their own (GoCommerce D473), above this one's options. -->
				<OtherColours />

				<!-- A product sold as a mix (GoCommerce D554) picks its variants with the steppers by the add button. -->
				{#if !mixVariants(data?.product).length}
					<div bind:this={variationEl} class="contents">
						<ProductVariation />
					</div>
				{/if}

				<!-- Single, or a box or carton of the chosen variant (GoCommerce D485); absent when it has none. -->
				<PackPicker />

				<!-- Buy more, pay less (GoCommerce D566); absent unless the product has quantity pricing. -->
				<QuantityPrices />

				<!-- In flow on every viewport; on a phone the sticky bar at the foot repeats it. -->
				<!-- The order bump sits right above the button that buys it (GoCommerce D133). -->
				<CompleteTheSet />

				<!-- A file the product asks for, such as a prescription (GoCommerce D444). -->
				<ProductOrderFile />
				<!-- A product booked by time asks for its slot before the bag (GoCommerce D463). -->
				{#if isBookable(data?.product)}
					<BookingPicker />
				{/if}
				<!-- A product hired out by the day asks for its pickup and return dates (GoCommerce ext/rentals). -->
				{#if isRental(data?.product)}
					<RentalPicker />
				{/if}

				<!-- On a phone with the sticky bar showing, the bar carries Add to bag: one button at a time. -->
				<ProductCartAndWishlistButtons hideCta={showStickyBar} />

				<!-- Milk or a tiffin on chosen days (GoCommerce D579). The flag keeps every other product
				     page from asking the engine. -->
				{#if data?.product?.metadata?.delivery_plan === true}
					<DeliveryPlanForm />
				{/if}

				{#if showDeliveryCheck}
					<DeliveryCheck country={data?.store?.businessCountry || 'IN'} />
				{/if}

				{#if digital}
					<div class="flex flex-col gap-1.5 border-t pt-3 text-sm">
						<p class="flex items-center gap-2 font-medium text-foreground">
							<Download class="size-4 shrink-0" aria-hidden="true" />
							Instant download
							{#if digital.formats.length}<span class="font-normal text-muted-foreground">· {digital.formats.join(', ')}</span>{/if}
						</p>
						<p class="text-muted-foreground">
							{digital.files === 1 ? 'Your file is' : `Your ${digital.files} files are`} ready to download as soon as you pay. Nothing is posted.
						</p>
						{#if hasRefundPolicy}
							<p class="flex items-center gap-2 text-muted-foreground">
								<RotateCcw class="size-4 shrink-0" aria-hidden="true" />
								<PolicyLink href="/refund-policy" class="underline underline-offset-4 hover:text-foreground">Returns and refunds</PolicyLink>
							</p>
						{/if}
					</div>
				{:else if showPincodeCheck}
					<div class="flex flex-col gap-2 border-t pt-3">
						<div class="flex items-center gap-2">
							<Truck class="size-4 text-muted-foreground" />
							<span id="pdp-delivery-label" class="text-sm text-foreground">Delivery options</span>
						</div>
						<PincodeCheck />
					</div>
				{:else if hasShippingPolicy || hasRefundPolicy || cod}
					<!-- No delivery plugin on this store, so nothing is promised on the merchant's
					     behalf: their own published policies are linked instead, and cash on delivery is
					     named only when the store has switched it on. -->
					<div class="flex flex-col gap-2 border-t pt-3 text-sm">
						{#if hasShippingPolicy}
							<p class="flex items-center gap-2 text-muted-foreground">
								<Truck class="size-4 shrink-0" aria-hidden="true" />
								<PolicyLink href="/shipping-policy" class="hit-44 underline underline-offset-4 transition-colors hover:text-foreground"
									>Shipping and delivery</PolicyLink
								>
							</p>
						{/if}
						{#if cod}
							<p class="flex items-center gap-2 text-muted-foreground" data-testid="pdp-cod">
								<Banknote class="size-4 shrink-0" aria-hidden="true" />
								Cash on delivery available
							</p>
						{/if}
						{#if hasRefundPolicy}
							<p class="flex items-center gap-2 text-muted-foreground">
								<RotateCcw class="size-4 shrink-0" aria-hidden="true" />
								<PolicyLink href="/refund-policy" class="hit-44 underline underline-offset-4 transition-colors hover:text-foreground"
									>Returns and refunds</PolicyLink
								>
							</p>
						{/if}
					</div>
				{/if}

				<!-- The store's coupon codes, each with Copy, beside the delivery check. -->
				<ProductOffers />

				<!-- The store's own trust badges (Content > Themes), where it wrote any. -->
				<OrderTrustBadges storeOnly />

				{#if productState.returnPlugin?.active && productState.returnPlugin?.html}
					<div>
						<h2 class="mb-1 text-sm font-semibold text-foreground">Returns and exchanges</h2>
						<div class="text-sm leading-relaxed text-muted-foreground {!productState.showReturnPolicy ? 'line-clamp-2 overflow-hidden' : ''}">
							{@html productState.returnPlugin?.html}
						</div>

						{#if productState.returnPlugin?.below_more}
							<Button variant="link" class="mt-1 h-auto p-0 text-sm" onclick={() => (productState.showReturnPolicy = !productState.showReturnPolicy)}>
								{productState.showReturnPolicy ? 'Show less' : 'Read full policy'}
							</Button>
						{/if}
					</div>
				{/if}

				<!-- The shop's highlights (GoCommerce D134), above the description they summarise. -->
				<ProductHighlights />

				<!-- The accordion stack is one region: each panel draws its own hairline rule, so the
				     column gap must not also apply between them. -->
				<div>
					<StoreCheck />
					<ProductSpecifications />
					<ProductDescription />
					<!-- The shop's named sections (GoCommerce D534), closed under the description. -->
					<ProductSections />
				</div>

				<ProductMetaDataSection />

				<ProductTags />
			</div>
		</div>
	{/if}
{/snippet}

{#snippet mainProduct()}
	{@render breadcrumbs()}
	<div class="page-width intra-gap edp-root flex flex-col">
		{@render core()}
		<ShowcaseVideos place={data?.product?.id ? { product: data.product.id } : null} />
	</div>
{/snippet}

<!-- The two parts the built-in page draws under the core, as sections a template can move or hide.
     Each keeps the page's column and the gap the built-in page puts between them. -->
{#snippet reviews()}
	<div class="page-width mt-2 sm:mt-4">
		<ProductReviewsSection />
	</div>
{/snippet}

{#snippet crossSells(section: ComposerSection)}
	<div class="page-width mt-2 sm:mt-4">
		<CrossSells heading={text(section.settings, 'heading')} />
	</div>
{/snippet}

{#snippet related(section: ComposerSection)}
	<div class="page-width mt-2 sm:mt-4">
		<RelatedProducts heading={text(section.settings, 'heading')} />
	</div>
{/snippet}

{#if template}
	<PageComposer
		layout={template}
		page="product"
		parts={{ 'main-product': mainProduct, 'cross-sells': crossSells, 'product-reviews': reviews, 'related-products': related }}
		aspectRatio="{aspectWidth} / {aspectHeight}"
		editorOrigin={data?.editorOrigin ?? null}
		onsaved={() => invalidate(LAYOUT_DEPENDENCY)}
	/>
{:else}
	{@render breadcrumbs()}
	<div class="page-width intra-gap edp-root flex flex-col">
		{@render core()}

		<ShowcaseVideos place={data?.product?.id ? { product: data.product.id } : null} />

		<CrossSells />

		<ProductReviewsSection />

		<RelatedProducts />
	</div>
{/if}

<!-- Mobile purchase bar. Fixed, not sticky: stuck to the last flow element it rendered mid-screen
     on short pages and left the viewport entirely at the foot of the page, which is exactly where
     a shopper who has read the description reaches for it. -->
{#if showStickyBar}
	<div
		bind:this={stickyBarEl}
		transition:fly={{ y: 24, duration: prefersReducedMotion.current ? 0 : 200 }}
		class="edp-mobilebar fixed inset-x-0 bottom-[var(--bottom-bar-space,0px)] z-sticky border-t bg-background px-4 pb-[max(0.75rem,calc(env(safe-area-inset-bottom,0px)-var(--bottom-bar-space,0px)))] pt-3 shadow-z-2 sm:hidden"
	>
		<ProductCartAndWishlistButtons showWishlist={false} compact />
	</div>
{/if}

<LoginModal bind:show={productState.showLoginModal} />

<EnquiryModal
	isOpen={productState.showEnquiryModal}
	productId={data?.product?.id}
	productTitle={data?.product?.title}
	onClose={() => (productState.showEnquiryModal = false)}
/>

<!-- {/snippet}
</ProductRenderer> -->

<style>
	/* Refined Editorial — default theme only. Route component renders for all themes,
	   so every rule is gated under [data-theme='default']. */
	:global([data-theme='default'] .edp-grid) {
		/* Was clamp(28px, 5vw, 72px) — a 72px trench between the image and the buy box at 1440,
		   which pushed the purchase column toward the right edge and made the two halves read as
		   unrelated pages. 24-48px is the project's own gutter range. */
		column-gap: clamp(24px, 3.5vw, 48px);
		row-gap: 16px;
	}

	/* On top of the grid's own column gap this was a second, larger indent — 44px of padding
	   inside a 72px gutter. The gap belongs to the grid; the buy box only needs a hairline of
	   optical separation. */
	@media (min-width: 1024px) {
		:global([data-theme='default'] .edp-buybox) {
			padding-left: clamp(8px, 1.5vw, 20px);
		}
	}

	:global([data-theme='default'] .edp-mobilebar) {
		background: var(--ed-surface);
		border-top: 1px solid var(--ed-line);
	}

	:global([data-theme='default'] .edp-empty-title) {
		font-family: var(--ed-display);
		font-weight: var(--weight-heading);
		letter-spacing: var(--tracking-title);
		/* An error state does not need a 41.6px display heading: the page-title step, as the
		   listing's empty state. */
		font-size: var(--type-page-title);
		line-height: var(--leading-title);
		color: var(--ed-ink);
	}

	:global([data-theme='default'] .edp-empty-link) {
		color: var(--ed-ink);
		font-size: 0.75rem;
		text-decoration: none;
		border-bottom: 1px solid var(--ed-ink);
		padding-bottom: 2px;
	}
</style>
