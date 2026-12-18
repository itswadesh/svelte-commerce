import { isBackorder, isOutOfStock } from '$lib/product/stock'

/**
 * Helpers shared by the app's JSON-LD emitters.
 *
 * `parseHTMLToText` in @misiki/kitcommerce-core is currently `return html` (an identity
 * function), so descriptions handed to the vendored schema components keep their markup.
 * Clean text here, at the call site, before it reaches any schema.
 */
export const cleanSchemaText = (value: unknown): string =>
	String(value ?? '')
		.replace(/<[^>]*>/g, ' ')
		.replace(/\s+/g, ' ')
		.trim()

/**
 * JSON-LD without its empty values: null, blank strings, empty lists, and objects left with
 * nothing but their `@type`. A store that never filled in its address published
 * `"streetAddress": null` and an empty `sameAs`, which say nothing and fail validators. An object
 * holding only an `@id` is a reference and stays. Undefined when nothing is left.
 */
export const compactSchema = (value: unknown): unknown => {
	if (Array.isArray(value)) {
		const items = value.map(compactSchema).filter((item) => item !== undefined)
		return items.length ? items : undefined
	}
	if (value && typeof value === 'object') {
		const entries = Object.entries(value)
			.map(([key, item]) => [key, compactSchema(item)] as const)
			.filter(([, item]) => item !== undefined)
		return entries.some(([key]) => key !== '@type' && key !== '@context') ? Object.fromEntries(entries) : undefined
	}
	if (value === null || (typeof value === 'string' && !value.trim())) return undefined
	return value
}

/** Join an origin and a slug with exactly one `/` (origin has no trailing slash, slugs are bare). */
// The origin a store's links are indexed under (GoCommerce D535): the address the engine knows the
// store by, its own domain once it has one, else the one this request came in at. Only an
// http(s) origin is taken, so a bad value cannot put a javascript: link in a canonical.
export const siteOrigin = (store: { storefrontUrl?: unknown } | null | undefined, url: URL): string => {
	const own = typeof store?.storefrontUrl === 'string' ? store.storefrontUrl : ''
	try {
		const parsed = new URL(own)
		if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.origin
	} catch {
		// empty or not a URL: fall back below
	}
	return url.origin
}

export const absoluteUrl = (origin: string, slug: unknown): string =>
	`${origin}/${String(slug ?? '').replace(/^\/+/, '')}`

/**
 * A picture's full address. Backends hand some pictures over as site-relative paths
 * ("/backend/media/…"), and Facebook, WhatsApp, X and Google read an image only from a full URL.
 * One that is already absolute is kept; one that cannot be parsed is dropped.
 */
export const mediaUrl = (origin: string, src: unknown): string => {
	const value = String(src ?? '').trim()
	if (!value) return ''
	try {
		return new URL(value, `${origin}/`).href
	} catch {
		return ''
	}
}

/** UN/CEFACT codes for the weight units a store can choose; schema.org reads unitCode. */
const WEIGHT_UNIT_CODES: Record<string, string> = { g: 'GRM', gm: 'GRM', gram: 'GRM', grams: 'GRM', kg: 'KGM', lb: 'LBR', lbs: 'LBR', oz: 'ONZ' }

/** A product's weight as a QuantitativeValue, or undefined when the unit is unknown: a bare
 *  number could be grams or kilograms, so it is not published at all. */
export const weightValue = (weight: unknown, unit: unknown) => {
	const value = Number(weight)
	const unitText = String(unit ?? '').trim()
	const unitCode = WEIGHT_UNIT_CODES[unitText.toLowerCase()]
	if (!(value > 0) || !unitCode) return undefined
	return { '@type': 'QuantitativeValue', value, unitCode, unitText }
}

/** A product's weight in its own unit (GoCommerce sends one per product, D592), else the store's.
 *  A volume (ml, L) has no weight code, so it is left out rather than published as grams. */
export const productWeight = (p: { weight?: unknown; weightUnit?: unknown } | null | undefined, storeUnit: unknown) =>
	weightValue(p?.weight, p?.weightUnit || storeUnit)

/**
 * A BreadcrumbList from the store's home page, through a category trail, to the page itself.
 * Crumbs with no name or no address are dropped before numbering, so positions stay 1..n.
 */
export const breadcrumbList = (
	origin: string,
	homeName: string,
	trail: Array<{ name?: unknown; slug?: unknown }>,
	leaf?: { name: unknown; url: string }
) => {
	const crumbs = [
		{ name: cleanSchemaText(homeName) || 'Home', item: `${origin}/` },
		...trail.map((c) => ({ name: cleanSchemaText(c?.name), item: cleanSchemaText(c?.slug) ? absoluteUrl(origin, cleanSchemaText(c?.slug)) : '' })),
		...(leaf ? [{ name: cleanSchemaText(leaf.name), item: leaf.url }] : [])
	].filter((c) => c.name && c.item)
	if (crumbs.length < 2) return ''
	return {
		'@context': 'https://schema.org',
		'@type': 'BreadcrumbList',
		itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: c.item }))
	}
}

/**
 * A ProductGroup's ID, the same whichever variant is chosen and never one variant's own SKU: the
 * grouped SKU, the parent SKU when no variant carries it, else the product's handle. GoCommerce
 * hands the first variant's SKU up as the product's, which made the group look like one size of
 * itself (SNX-008).
 */
export const productGroupId = (p: { groupedSku?: unknown; sku?: unknown; slug?: unknown; id?: unknown; variants?: { sku?: unknown }[] }): string => {
	const own = String(p?.sku ?? '')
	const childSku = (p?.variants ?? []).some((v) => String(v?.sku ?? '') === own)
	return String(p?.groupedSku || (own && !childSku ? own : '') || p?.slug || p?.id || '')
}

/** A variant's name as a shopping feed shows it: "Kurta set – Black / M", not "Black / M". */
export const variantName = (product: unknown, variant: unknown): string => {
	const name = cleanSchemaText(product)
	const label = cleanSchemaText(variant)
	if (!name || !label || label.toLowerCase().includes(name.toLowerCase())) return label || name
	return `${name} – ${label}`
}

/** A name Google accepts: at most 150 characters, cut at a word boundary. The visible title stays whole. */
export const schemaName = (value: unknown, max = 150): string => {
	const name = cleanSchemaText(value)
	if (name.length <= max) return name
	const cut = name.slice(0, max - 1)
	const space = cut.lastIndexOf(' ')
	return `${(space > max / 2 ? cut.slice(0, space) : cut).replace(/[\s,.;:–-]+$/, '')}…`
}

/** schema.org ItemAvailability is an enumeration of URIs, not bare names. */
export const availabilityUrl = (stock: unknown): string =>
	Number(stock) > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock'

/** Availability of a product or variant record, by the same rule as the Add to bag button. */
export const stockAvailabilityUrl = (source: Parameters<typeof isOutOfStock>[0]): string =>
	isOutOfStock(source)
		? 'https://schema.org/OutOfStock'
		: isBackorder(source)
			? 'https://schema.org/BackOrder'
			: 'https://schema.org/InStock'
