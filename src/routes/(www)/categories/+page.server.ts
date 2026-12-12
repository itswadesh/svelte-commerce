import { wwwCategoriesLoadServer } from '$lib/core/load-functions/index.js'
import { gocommerceEngine, gocommerceStore } from '$lib/server/gocommerce'
import { activeBackendProxy } from '$lib/core/connectors/init'
import { ownCategoryPictures } from '$lib/server/category-pictures'
import { themeOptions } from '$lib/composer/theme-options'
import type { ServerLoad } from '@sveltejs/kit'

// The core loader fills every category's `img` with a *guessed* URL on another company's bucket —
// `https://s3.ap-south-1.amazonaws.com/litekart.in/categories/<slug>.png` — whenever the category
// has no thumbnail of its own, and its hardcoded fallback list points at six more of the same.
// For any store that is not litekart.in those URLs are hotlinked third-party assets at best and
// broken images at worst. Strip them so the page renders its own picture or initial instead.
const FOREIGN_IMAGE = /s3\.[a-z0-9-]+\.amazonaws\.com\/litekart\.in\//i

type Card = { name: string; slug: string; img?: string; count?: number }
type Category = Card & { id?: string; children?: Card[] }

// The engine's own paths (/media/…, /sample-media/…) go out the way the connector's mediaUrl sends
// its pictures: through this storefront's proxy mount when there is one, else from the engine
// itself. A full URL stays as it is.
const media = (url: unknown, engine: string) =>
	typeof url !== 'string' || !url
		? undefined
		: url.startsWith('/') && !url.startsWith('//')
			? `${(activeBackendProxy()?.path ?? engine).replace(/\/+$/, '')}${url}`
			: url

// ponytail: one engine call per card, capped; a store with more cards shows the rest without a picture or count.
const MAX_LOOKUPS = 60

/**
 * A GoCommerce category's product count (its sub-categories' products included) and its first
 * product's picture, which the card shows when the merchant gave the category none. Undefined on
 * any failure: the card then has no count rather than a wrong one.
 */
async function facts(engine: string, store: string, slug: string, fetchFn: typeof fetch) {
	try {
		const res = await fetchFn(`${engine.replace(/\/+$/, '')}/api/categories/${encodeURIComponent(slug)}?limit=1`, {
			headers: { accept: 'application/json', 'x-store': store },
			signal: AbortSignal.timeout(2500)
		})
		if (!res.ok) return undefined
		const body = await res.json()
		const total = Number(body?.meta?.total)
		return { count: Number.isFinite(total) ? total : undefined, img: media(body?.data?.products?.[0]?.image_url, engine) }
	} catch {
		return undefined
	}
}

type Offer = { image: string; mobileImage: string; title: string; link: string }

/**
 * The slides the store added for the Categories page in Themes › Banners, as its offers banner
 * (GoCommerce D555). The engine sends the switch only to a Pro store. Empty on any failure: the
 * page is whole without it.
 */
async function offers(engine: string, store: string, fetchFn: typeof fetch): Promise<Offer[]> {
	try {
		const res = await fetchFn(`${engine.replace(/\/+$/, '')}/x/banners?page=categories`, {
			headers: { accept: 'application/json', 'x-store': store },
			signal: AbortSignal.timeout(2500)
		})
		if (!res.ok) return []
		const body = await res.json()
		const slides = (body?.data?.slides ?? []) as { title?: string; link?: string; image_url?: string; mobile_image_url?: string }[]
		return slides
			.map((b) => {
				const image = media(b.image_url, engine) ?? ''
				return { image, mobileImage: media(b.mobile_image_url, engine) || image, title: b.title ?? '', link: typeof b.link === 'string' && b.link.startsWith('/') && !b.link.startsWith('//') ? b.link : '' }
			})
			.filter((b) => b.image)
			.slice(0, 3)
	} catch {
		return []
	}
}

export const load: ServerLoad = async (event) => {
	// Deliberately not re-typed: annotating the return here would narrow the category shape the
	// page consumes (slug, name, children) down to whatever this file happens to name.
	const data = await wwwCategoriesLoadServer(event)
	const categories = (data?.categories ?? []) as Category[]

	for (const category of categories) {
		if (category?.img && FOREIGN_IMAGE.test(category.img)) category.img = ''
	}

	const engine = gocommerceEngine()
	const store = gocommerceStore(event.url.host.replace(/:\d+$/, ''))
	let offerSlides: Offer[] = []
	if (engine && store) {
		const { themeSettings } = (await event.parent()) as { themeSettings?: Record<string, unknown> }
		const offersLoad = themeOptions(themeSettings).categories_offers ? offers(engine, store, fetch) : Promise.resolve([])
		// A category's own picture first, for top and sub-categories alike; a product photo only
		// when the merchant gave it none.
		const own = await ownCategoryPictures(engine, store, (url) => media(url, engine), fetch)
		for (const card of categories.flatMap((c) => [c, ...(c.children ?? [])])) {
			card.img = own.get(card.slug) || card.img
		}
		const cards = categories.flatMap((c) => [c, ...(c.children ?? [])]).slice(0, MAX_LOOKUPS)
		await Promise.all(
			cards.map(async (card) => {
				const found = await facts(engine, store, card.slug, fetch)
				if (!found) return
				card.count = found.count
				card.img ||= found.img
			})
		)
		offerSlides = await offersLoad
	}

	return { ...data, offers: offerSlides }
}
