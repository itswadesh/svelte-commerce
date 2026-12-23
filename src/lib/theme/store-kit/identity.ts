// Shared by the store themes (src/themes/garden-bazaar, src/themes/aurum), which draw the store's own
// identity and home sections the same way. A part of core so neither theme reaches into the other.

import { safeHref } from '$lib/composer/helpers.js'
import { addressLines, inIndia, phoneLink } from '$lib/components/contact/contact-facts.js'

export type Choice = {
	id: string
	price: number
	title?: string
	active?: boolean
	manageInventory?: boolean
	stock?: number
	allowBackorder?: boolean
	options?: { value: string }[]
}

/**
 * Who the store is, as the theme shows it: only what the active store set (Store settings), never
 * Garden Bazaar's own details (owner, 18 Dec 2026: "It must display stores own details instead of
 * gamla bazar details"). A fact the store has not set is absent and its part is not drawn.
 */
export type GardenIdentity = {
	name: string
	/** The name split for the two-tone wordmark: "GamlaBazaar" → ["Gamla", "Bazaar"]. */
	mark: [string, string]
	tagline: string
	legalName: string
	taxId: string
	email: string
	phone: { label: string; href: string } | null
	address: string[]
}

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

export function wordmark(name: string): [string, string] {
	const space = name.lastIndexOf(' ')
	if (space > 0) return [name.slice(0, space + 1), name.slice(space + 1)]
	const camel = name.match(/^(.*[a-z])([A-Z][a-z].*)$/)
	return camel ? [camel[1], camel[2]] : [name, '']
}

export function gardenIdentity(store: Record<string, any> | null | undefined): GardenIdentity {
	const s = store ?? {}
	const name = text(s.name)
	const legalName = text(s.businessLegalName)
	const india = inIndia(s.businessCountry)
	return {
		name,
		mark: wordmark(name),
		tagline: text(s.description),
		// The registered entity only when it is not the shop's own name again.
		legalName: legalName && legalName.toLowerCase() !== name.toLowerCase() ? legalName : '',
		taxId: text(s.businessTaxId),
		email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text(s.businessEmail)) ? text(s.businessEmail) : '',
		phone: phoneLink(s.businessPhone, india),
		address: addressLines(s.address)
	}
}

/** A product title without the store's name in front ("GamlaBazaar Hanging Pot" → "Hanging Pot"). */
export function withoutStoreName(title: string, storeName: string): string {
	// "GamlaBazaar" also matches "Gamla Bazaar".
	const words = storeName.trim().split(/\s+|(?<=[a-z])(?=[A-Z])/).filter(Boolean)
	if (!words.length) return title
	const escaped = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s*')
	return title.replace(new RegExp(`^${escaped}\\s+`, 'i'), '')
}

export function available(v: Choice) {
	return !!v.id && v.active !== false && Number.isFinite(v.price) && (!v.manageInventory || !!v.allowBackorder || (v.stock ?? 0) > 0)
}

export function choiceLabel(v: Choice) {
	return (
		v.options
			?.map((o) => o.value)
			.filter(Boolean)
			.join(' / ') ||
		v.title ||
		v.id
	)
}


export type GardenLink = { name: string; href: string }

/** A store menu's top-level links that go somewhere on this site or the web. */
export function menuLinks(store: Record<string, any> | null | undefined, menuId: 'header' | 'footer'): GardenLink[] {
	const menu = (Array.isArray(store?.menu) ? store.menu : []).find((m: any) => m?.menuId === menuId)
	const out: GardenLink[] = []
	for (const item of Array.isArray(menu?.items) ? menu.items : []) {
		const name = text(item?.name)
		const href = safeHref(item?.link)
		if (name && href) out.push({ name, href })
	}
	return out
}

/**
 * The header's main links: Home and the category shelf, the store's own header menu, then New
 * Arrivals and Contact Us. A link the menu already has is not repeated.
 */
export function primaryLinks(store: Record<string, any> | null | undefined): GardenLink[] {
	const links = [{ name: 'Shop by Category', href: '/#shop-categories' }, ...menuLinks(store, 'header'), { name: 'New Arrivals', href: '/products?sort=updatedAt%3Adesc' }, { name: 'Contact Us', href: '/contact-us' }]
	const seen = new Set(['/'])
	return links.filter((l) => !seen.has(l.href) && !!seen.add(l.href))
}

