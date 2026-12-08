/**
 * Buying by the box or carton (GoCommerce D485). While a store's Pack sizes switch is on, each
 * variant carries `packs`; a pack line in the bag holds packs, so its quantity and price are per
 * pack, and its stock is quantity × units. With the switch off, or a variant with no packs, none of
 * this shows and the page buys singly as it always has.
 */

export type Pack = { id: string; name: string; units: number; price: number; available: number; inStock: boolean }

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
 * How many packs to say are left: the count at or below the store's low-stock line, else 0. A
 * variant that does not count its stock, or sells past it, never runs low.
 */
export function packsLeft(pack: Pack, variant: Variant, lowStockAt: number): number {
	if (variant?.manageInventory === false || variant?.allowBackorder || !pack.inStock) return 0
	const n = Number(pack.available) || 0
	return n > 0 && n <= lowStockAt ? n : 0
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
