/**
 * Buying by the box or carton (GoCommerce D485). While a store's Pack sizes switch is on, each
 * variant carries `packs`; a pack line in the bag holds packs, so its quantity and price are per
 * pack, and its stock is quantity × units. With the switch off, or a variant with no packs, none of
 * this shows and the page buys singly as it always has.
 */

export type Pack = {
	id: string
	name: string
	units: number
	price: number
	available: number
	inStock: boolean
	sku?: string | null
	/** The pack's own barcode; null or absent when it has none, or the connector is older than 0.125.0. */
	barcode?: string | null
	/** The pack's own minimum, in packs (packMinOf reads it); absent while the connector does not map it. */
	minQuantity?: number | null
	min_quantity?: number | null
	/** The product picture the store chose for this pack; null or absent when it has none, or the connector is older than 0.127.0. */
	image?: string | null
	/** One pack's weight in grams, its own when `ownWeight`, else units × the variant's; null when unknown (connector 0.127.0). */
	weightGrams?: number | null
	ownWeight?: boolean
}

type Variant = { packs?: unknown; manageInventory?: boolean; allowBackorder?: boolean } | null | undefined

/** The packs a variant is sold in; none while the store's switch is off. */
export const packsOf = (variant: Variant): Pack[] => (Array.isArray(variant?.packs) ? (variant.packs as Pack[]) : [])

/** The pack the shopper chose on this product page; '' is "Single". */
export const packChoice = $state({ productId: '', packId: '' })

/** The chosen pack when it belongs to this product and the variant now shown, otherwise null (single). */
export function chosenPack(productId: string, variant: Variant): Pack | null {
	if (!packChoice.packId || packChoice.productId !== productId) return null
	return packsOf(variant).find((p) => p.id === packChoice.packId) ?? null
}

/**
 * The SKU to show for what the shopper is about to buy: the chosen pack's own, when the store gave
 * it one, else the variant's. A pack without its own SKU is sold under the variant's, as the engine
 * writes it on the order line.
 */
export function packSku(pack: Pack | null, variantSku: unknown): string {
	return ownOr(pack?.sku, variantSku)
}

/**
 * The barcode to show for what the shopper is about to buy: the chosen pack's own, else the
 * variant's. A box of 12 is scanned under its own code, so showing the single's beside it is wrong.
 */
export function packBarcode(pack: Pack | null, variantBarcode: unknown): string {
	return ownOr(pack?.barcode, variantBarcode)
}

/**
 * The gallery with the chosen pack's photo first: what the shopper sees when they pick "Pack of 12"
 * is the box, not the single. A pack without a photo, or none chosen, leaves the gallery as it is.
 * The photo is one of the product's own, so it is moved to the front rather than shown twice.
 */
export function packGallery(pack: Pack | null, images: string[]): string[] {
	const photo = typeof pack?.image === 'string' ? pack.image.trim() : ''
	if (!photo) return images
	return [photo, ...images.filter((img) => img !== photo)]
}

/**
 * The weight the specifications row shows: a chosen pack's own (or the engine's units × the single's)
 * once it has one, else the variant's in the variant's unit. The pack's figure is grams, so it reads
 * in kilograms only when the variant is weighed in kilograms; a bottle's pack reads as a weight in
 * grams, since that is what the store saved for it.
 */
export function packWeight(pack: Pack | null, weight: unknown, unit: string): { weight: string; unit: string } {
	const grams = Number(pack?.weightGrams)
	if (!pack || !Number.isFinite(grams) || grams <= 0) return { weight: unit && weight ? String(weight) : '', unit }
	if (unit.trim().toLowerCase() === 'kg') return { weight: String(Math.round(grams) / 1000), unit }
	return { weight: String(Math.round(grams)), unit: 'g' }
}

function ownOr(own: unknown, fallback: unknown): string {
	const mine = typeof own === 'string' ? own.trim() : ''
	return mine || (fallback ? String(fallback) : '')
}

/**
 * How many packs to say are left: the count at or below the store's low-stock line, else 0. A
 * variant that does not count its stock, or sells past it, never runs low.
 */
export function packsLeft(pack: Pack, variant: Variant, lowStockAt: number): number {
	if (variant?.manageInventory === false || variant?.allowBackorder || !pack.inStock) return 0
	const n = Number(pack.available) || 0
	return n > 0 && n <= lowStockAt ? n : 0
}

/**
 * "Buy again" items bought as a pack, given that pack: today's, found by its units on the item's
 * variant, since an order line keeps the pack's name and units but not its id (a variant has one
 * pack of each size). `packGone` marks a pack no longer sold, which is bought again on its page,
 * never as single units. The connector's buyAgain drops the pack, so it is read from the same
 * orders as `orders` maps them: an item is its variant's newest line, as buyAgain chooses it.
 */
export async function withBuyAgainPacks<T extends { variantId: string; slug?: string }>(
	items: T[],
	orders: { lineItems?: { variantId?: string; packName?: string | null; packUnits?: number | null }[] }[],
	getProduct: (slug: string) => Promise<{ variants?: { id?: unknown; packs?: unknown }[] } | null>
): Promise<(T & { pack?: Pack | null; packName?: string; packGone?: boolean })[]> {
	const lines = orders.flatMap((o) => o.lineItems ?? [])
	return Promise.all(
		items.map(async (item) => {
			const line = lines.find((l) => l.variantId === item.variantId)
			if (!line?.packName) return item
			const product = item.slug ? await getProduct(item.slug).catch(() => null) : null
			const variant = product?.variants?.find((v) => String(v.id) === item.variantId)
			const pack = packsOf(variant).find((p) => p.units === line.packUnits) ?? null
			return { ...item, pack, packName: line.packName, packGone: !pack }
		})
	)
}

/** "2 × Box of 12 (24 units)" for a bag or order line bought as a pack; '' for one bought singly. */
export function packLineLabel(line: unknown): string {
	const l = line as { packName?: unknown; packUnits?: unknown; qty?: unknown } | null | undefined
	const name = typeof l?.packName === 'string' ? l.packName.trim() : ''
	if (!name) return ''
	const qty = Number(l?.qty) || 0
	const units = Number(l?.packUnits) || 0
	return units && qty ? `${qty} × ${name} (${qty * units} units)` : `${qty || 1} × ${name}`
}
