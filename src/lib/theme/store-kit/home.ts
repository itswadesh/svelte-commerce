// Shared by the store themes (src/themes/garden-bazaar, src/themes/aurum), which draw the store's own
// identity and home sections the same way. A part of core so neither theme reaches into the other.

import {
	benefitItems,
	collectionCards,
	columnItems,
	paragraphs,
	safeHref,
	slideItems,
	text,
	videoEmbed,
	type ComposerSection
} from '$lib/composer/helpers.js'

/**
 * What the Garden Bazaar home page shows, read from the store's own data (owner, 18 Dec 2026: "In
 * garden bazaar theme the homepage content is static, make it dynamic"). The design stays as it was
 * ("The design is exactly how we want, don't change it"); only where each part's words, pictures and
 * links come from changed. A part with nothing to show is empty and is not drawn: never another
 * store's copy, never a placeholder.
 *
 * Which data feeds which part, in the page's order:
 * - category list on the left, the three range links, the quick links: the store's categories
 * - the hero: the first slideshow (Themes › Banners' home slides come first, see withBanners)
 * - the three shortcuts beside it: the first multi-column section without pictures
 * - the green band: the first benefits section
 * - In the Garden: the video sections with a video file, one tab each when there are several
 * - Shop by Category: the first bento grid, else the categories that have a picture
 * - Explore Our Collections: the first collection list
 * - Shop by Budget: the second slideshow, titled by its heading and subtitle (engine D601)
 * - Featured: the first product grid; Explore All Products: the product grids after it
 * - Planters for Every Space: the first multi-column section with pictures (Themes › Banners'
 *   banner grids arrive as these)
 */

export type GardenIcon = 'hanging' | 'leaf' | 'house' | 'sun' | 'pot' | 'tray' | 'sprout' | 'box' | 'help'

/** A category as the storefront's category list carries it (the connector's `toCategory`). */
export type GardenCategoryInput = {
	name?: string
	title?: string
	slug?: string
	link?: string
	thumbnail?: string | null
	description?: string | null
}

export type GardenCategory = { name: string; href: string; image: string; description: string; icon: GardenIcon }
export type GardenTile = { title: string; text: string; href: string; image: string; cta: string; icon: GardenIcon }
export type GardenSlide = { image: string; mobileImage: string; heading: string; text: string; buttonText: string; href: string }
export type GardenVideo = { title: string; caption: string; src: string; poster: string; credit: { href: string; label: string } | null }
export type GardenBand = { title: string; subtitle: string; items: GardenTile[] }
export type GardenShelf = { title: string; products: any[] }

export type GardenHomeView = {
	categories: GardenCategory[]
	slides: GardenSlide[]
	shortcuts: GardenTile[]
	ranges: GardenCategory[]
	guides: GardenTile[]
	videos: GardenVideo[]
	categoryRail: GardenBand | null
	collections: GardenBand | null
	budget: GardenBand | null
	featured: GardenShelf | null
	catalogue: (GardenShelf & { link: string; linkText: string }) | null
	spaces: GardenBand | null
}

const plain = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
const firstParagraph = (v: unknown) => paragraphs(v).join(' ')
const record = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})

/** The icon a category or shortcut wears, from the words in its name or link. */
export function gardenIcon(name: string, href = ''): GardenIcon {
	const s = `${name} ${href}`.toLowerCase()
	if (/contact|help|support|question/.test(s)) return 'help'
	if (/hang/.test(s)) return 'hanging'
	if (/rail|leaf/.test(s)) return 'leaf'
	if (/indoor|house/.test(s)) return 'house'
	if (/outdoor|sun|patio/.test(s)) return 'sun'
	if (/tray|trough|saucer/.test(s)) return 'tray'
	if (/star|seed|sprout|new/.test(s)) return 'sprout'
	if (/pack|size|box|bundle/.test(s)) return 'box'
	return 'pot'
}

/** The store's categories that have a name and a page, once each, at most eighteen. */
export function gardenCategories(list: GardenCategoryInput[] | null | undefined): GardenCategory[] {
	const seen = new Set<string>()
	const out: GardenCategory[] = []
	for (const c of list ?? []) {
		const name = plain(c?.name) || plain(c?.title)
		const slug = plain(c?.slug)
		const href = safeHref(c?.link) || (slug ? `/${encodeURIComponent(slug)}` : '')
		if (!name || !href || seen.has(href)) continue
		seen.add(href)
		out.push({ name, href, image: safeHref(c?.thumbnail), description: plain(c?.description), icon: gardenIcon(name) })
	}
	return out.slice(0, 18)
}

const ofType = (sections: ComposerSection[], type: string) => sections.filter((s) => s?.type === type)

function columnTiles(items: unknown): GardenTile[] {
	return columnItems(items)
		.filter((c) => c.heading || c.linkText)
		.map((c) => ({
			title: c.heading || c.linkText,
			text: firstParagraph(c.text),
			href: c.link,
			image: c.image,
			cta: c.linkText,
			icon: gardenIcon(c.heading, c.link)
		}))
}

function bentoTiles(items: unknown): GardenTile[] {
	if (!Array.isArray(items)) return []
	return items
		.map((raw) => {
			const item = record(raw)
			const title = text(item, 'heading')
			return {
				title,
				text: firstParagraph(item.text),
				href: safeHref(item.link),
				image: safeHref(item.image),
				cta: text(item, 'link_text'),
				icon: gardenIcon(title)
			}
		})
		.filter((t) => t.title && t.href && t.image)
}

const band = (section: ComposerSection | undefined, items: GardenTile[], fallbackTitle = ''): GardenBand | null =>
	items.length ? { title: text(section?.settings, 'heading') || fallbackTitle, subtitle: text(section?.settings, 'subtitle'), items } : null

function slidesOf(section: ComposerSection | undefined): GardenSlide[] {
	return slideItems(section?.settings?.slides).map((x) => ({
		image: x.image,
		mobileImage: x.mobileImage || x.image,
		heading: x.heading,
		text: firstParagraph(x.text),
		buttonText: x.buttonText,
		href: safeHref(x.buttonLink)
	}))
}

export function gardenHome(sections: ComposerSection[] | null | undefined, categoryList?: GardenCategoryInput[] | null): GardenHomeView {
	const all = (sections ?? []).filter(Boolean)
	const categories = gardenCategories(categoryList)
	const shows = ofType(all, 'slideshow')

	const columns = ofType(all, 'multi-column').map((s) => ({ s, items: columnItems(s.settings?.items) }))
	const textColumns = columns.find((c) => c.items.length && c.items.every((i) => !i.image && !i.video))
	const pictureColumns = columns.find((c) => c.items.some((i) => i.image))

	const benefits = ofType(all, 'benefits')[0]
	const guides: GardenTile[] = benefitItems(benefits?.settings?.items)
		.slice(0, 4)
		.map((b) => ({ title: b.title, text: b.body, href: '', image: '', cta: '', icon: gardenIcon(b.title) }))

	const videos: GardenVideo[] = ofType(all, 'video')
		.map((s) => {
			const src = safeHref(s.settings?.video_file)
			const embed = videoEmbed(s.settings?.video_url)
			return {
				title: text(s.settings, 'heading'),
				caption: text(s.settings, 'caption'),
				src,
				poster: safeHref(s.settings?.poster),
				credit: src && embed ? { href: safeHref(s.settings?.video_url), label: embed.kind === 'youtube' ? 'YouTube' : 'Vimeo' } : null
			}
		})
		.filter((v) => v.src)
		.slice(0, 3)

	const bento = ofType(all, 'bento-grid').find((s) => bentoTiles(s.settings?.items).length)
	const categoryRail = bento
		? band(bento, bentoTiles(bento.settings?.items), 'Shop by Category')
		: band(
				undefined,
				categories.filter((c) => c.image).map((c) => ({ title: c.name, text: '', href: c.href, image: c.image, cta: '', icon: c.icon })),
				'Shop by Category'
			)

	const list = ofType(all, 'collection-list')[0]
	const collections = list
		? band(
				list,
				collectionCards(list)
					.filter((c) => c.image)
					.map((c) => ({ title: c.title, text: c.description ?? '', href: c.link, image: c.image ?? '', cta: '', icon: gardenIcon(c.title) }))
			)
		: null

	const budget = shows[1]
		? band(
				shows[1],
				slidesOf(shows[1])
					.filter((x) => x.heading && x.href)
					.map((x) => ({ title: x.heading, text: x.text, href: x.href, image: x.mobileImage, cta: x.buttonText, icon: 'pot' as GardenIcon }))
			)
		: null

	const grids = ofType(all, 'product-grid')
	const products = (s: ComposerSection | undefined) => (s?.products ?? []).filter((p) => p?.id)
	const first = grids[0]
	const featured = products(first).length ? { title: text(first.settings, 'heading'), products: products(first) } : null
	const rest = grids.slice(1)
	const restProducts = rest.flatMap(products)
	// With one grid, the catalogue shelf shows its products again, as the design always did.
	const shelf = restProducts.length ? restProducts : grids.flatMap(products).filter((p, i, a) => a.findIndex((q) => q.id === p.id) === i)
	const catalogue = shelf.length
		? {
				title: text(rest[0]?.settings, 'heading'),
				products: shelf,
				link: safeHref(rest[0]?.settings?.view_all_link) || '/products',
				linkText: text(rest[0]?.settings, 'view_all_text')
			}
		: null

	return {
		categories,
		slides: slidesOf(shows[0]),
		shortcuts: textColumns ? columnTiles(textColumns.s.settings?.items).slice(0, 3) : [],
		ranges: categories.slice(0, 3),
		guides,
		videos,
		categoryRail,
		collections,
		budget,
		featured,
		catalogue,
		spaces: pictureColumns
			? band(
					pictureColumns.s,
					columnTiles(pictureColumns.s.settings?.items).filter((t) => t.image && t.href)
				)
			: null
	}
}
