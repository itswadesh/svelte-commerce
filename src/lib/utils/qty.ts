// The most a shopper can type into a quantity box. The engine still refuses more than the stock
// or an offer's limit, with its own message; this only stops a slip like 1000 for 100.
export const MAX_QTY = 999

/** A typed quantity as a whole number from 1 to MAX_QTY, or null when it is anything else. */
export function parseQty(raw: string): number | null {
	const t = raw.trim()
	if (!/^\d+$/.test(t)) return null
	const n = Number(t)
	return n >= 1 && n <= MAX_QTY ? n : null
}

/**
 * A number typed into a product page stepper, held to the limits its + and - use: a whole number
 * is clamped to min..max, anything else puts the last value back.
 */
export function typedStep(raw: string, min: number, max: number, last: number): number {
	const t = raw.trim()
	if (!/^\d+$/.test(t) || max < min) return last
	return Math.min(max, Math.max(min, Number(t)))
}

type Line = {
	id?: unknown
	productId?: unknown
	variantId?: unknown
	qty?: unknown
	minQuantity?: unknown
	variantMinQuantity?: unknown
	packMinQuantity?: unknown
	pack_min_quantity?: unknown
	packUnits?: unknown
}

function wholeMin(raw: unknown): number {
	const n = Number(raw)
	return Number.isInteger(n) && n > 1 ? n : 1
}

/** A product's or bag line's minimum order quantity (GoCommerce D436): 1 when there is none. */
export function minQtyOf(x: { minQuantity?: unknown } | null | undefined): number {
	return wholeMin(x?.minQuantity)
}

/**
 * A minimum the store set on a pack or a variant: a whole number from 1, or null for none. Unlike a
 * product's, 1 here is a real answer: the nearest minimum set replaces the farther ones, so a box with
 * a minimum of 1 goes alone while singles are sold in fives.
 */
function setMin(raw: unknown): number | null {
	if (raw === null || raw === undefined || raw === '') return null
	const n = Number(raw)
	return Number.isInteger(n) && n >= 1 ? n : null
}

/**
 * A pack's own minimum, counted in packs, or null when it has none. `minQuantity` from a connector
 * that maps it, or the engine's `min_quantity` from one that passes the pack through as it came.
 */
export function packMinOf(pack: { minQuantity?: unknown; min_quantity?: unknown } | null | undefined): number | null {
	return setMin(pack?.minQuantity) ?? setMin(pack?.min_quantity)
}

/**
 * A variant's own minimum, or null when it has none. Its metadata first: the connector reads a 1 as
 * "no minimum", but on a variant a 1 replaces the product's.
 */
function variantOwnMin(v: { minQuantity?: unknown; metadata?: unknown } | null | undefined): number | null {
	const meta = v?.metadata as { min_quantity?: unknown } | null | undefined
	const own = setMin(meta?.min_quantity)
	if (own !== null) return own
	return wholeMin(v?.minQuantity) > 1 ? wholeMin(v?.minQuantity) : null
}

/**
 * Where the product page's stepper starts and how low it goes for what is chosen: the pack's own
 * minimum, else the variant's, else the product's. The nearest one set replaces the others, as the
 * engine counts it at checkout. A pack with none of its own is held to the farther minimum, which is
 * in units, so it needs enough whole packs to reach it.
 */
export function selectionMin(
	product: { minQuantity?: unknown } | null | undefined,
	variant: { minQuantity?: unknown; metadata?: unknown } | null | undefined,
	pack?: { units?: unknown; minQuantity?: unknown; min_quantity?: unknown } | null
): number {
	const own = pack ? packMinOf(pack) : null
	if (own !== null) return own
	const units = variantOwnMin(variant) ?? minQtyOf(product)
	const per = pack ? Math.max(1, Math.floor(Number(pack.units) || 1)) : 1
	return Math.max(1, Math.ceil(units / per))
}

/**
 * A variant's own minimum (GoCommerce D592), counted over that variant alone: the 6 g sachet sold in
 * twos beside a 20 g pack sold singly. Takes a product's variant: its `minQuantity`, or its metadata
 * from a connector that does not map it yet. 1 when none. A bag line carries `variantMinQuantity`.
 */
export function variantMinOf(v: { minQuantity?: unknown; metadata?: unknown } | null | undefined): number {
	const meta = v?.metadata as { min_quantity?: unknown } | null | undefined
	return Math.max(wholeMin(v?.minQuantity), wholeMin(meta?.min_quantity))
}

/** A bag line's pack minimum, in packs, or null: `packMinQuantity` once the connector maps it. */
function linePackMin(line: Line): number | null {
	return setMin(line?.packMinQuantity) ?? setMin(line?.pack_min_quantity)
}

/** How many units one of a bag line holds: its pack's units, or 1 for a line sold singly. */
function lineUnits(line: Line): number {
	return Math.max(1, Math.floor(Number(line?.packUnits) || 1))
}

/** A bag line's quantity in units: packs × units on a line bought by the pack. */
function unitsHeld(line: Line): number {
	return (Number(line?.qty) || 0) * lineUnits(line)
}

/** A minimum counted in units, as whole packs of this line: one Pack of 12 meets a minimum of 2. */
function inPacks(units: number, line: Line): number {
	return Math.max(1, Math.ceil(units / lineUnits(line)))
}

/**
 * The lowest a bag line can be set to while it stays in the bag. The nearest minimum set governs it,
 * as the engine counts it (minimumOf): the pack's own, in packs, for this line alone; then the
 * variant's own (D592), in units, over that variant's lines no pack minimum governs; then the
 * product's, in units, over every line of the product no nearer minimum governs, so a line beside
 * another size of the same product can go lower. A line bought by the pack meets a minimum in units
 * with enough whole packs, so a Pack of 12 under a Single minimum of 2 goes down to one.
 */
export function lineFloor(line: Line, lines: Line[] = []): number {
	const pack = linePackMin(line)
	if (pack !== null) return pack
	const others = lines.filter((l) => l?.id !== line.id && linePackMin(l) === null)
	// Read raw: a variant's 1 replaces the product's minimum, and the connector sends null for none.
	const own = setMin(line?.variantMinQuantity)
	if (own !== null) {
		const held = others
			.filter((l) => line.variantId != null && String(l?.variantId) === String(line.variantId))
			.reduce((n, l) => n + unitsHeld(l), 0)
		return inPacks(own - held, line)
	}
	const min = minQtyOf(line)
	if (min === 1) return 1
	// Only lines the product's minimum also governs count toward it, each in units.
	const held = others
		.filter((l) => String(l?.productId) === String(line.productId) && setMin(l?.variantMinQuantity) === null)
		.reduce((n, l) => n + unitsHeld(l), 0)
	return inPacks(min - held, line)
}

/**
 * What a bag line says under its title: the minimum that governs it, nearest first, in the line's
 * own count. A variant's or product's minimum is in units, so a line bought by the pack says how many
 * packs reach it, and nothing when one does.
 */
export function lineMinLabel(line: Line & { minQuantityMixed?: unknown }): string {
	const pack = linePackMin(line)
	if (pack !== null) return pack > 1 ? `Minimum order: ${pack}` : ''
	const own = setMin(line?.variantMinQuantity)
	if (own !== null) return inPacks(own, line) > 1 ? `Minimum order: ${inPacks(own, line)}` : ''
	const product = inPacks(minQtyOf(line), line)
	if (product === 1) return ''
	return `Minimum order: ${product}${line?.minQuantityMixed === true ? ', in any mix' : ''}`
}

export type MixVariant = {
	id: string
	title?: string
	price?: number | string | null
	active?: boolean
	stock?: number
	manageInventory?: boolean
	allowBackorder?: boolean
}
type MixProduct = { minQuantity?: unknown; minQuantityMixed?: unknown; variants?: unknown }

/**
 * The variants a product page sells as a mix (GoCommerce D554): a stepper for each when the store
 * counts the minimum across variants in any mix. Empty when the product is not sold that way, or has
 * fewer than two live variants, so the page keeps its single quantity box.
 */
export function mixVariants(product: MixProduct | null | undefined): MixVariant[] {
	if (product?.minQuantityMixed !== true || minQtyOf(product) === 1) return []
	const live = (Array.isArray(product.variants) ? (product.variants as MixVariant[]) : []).filter(
		(v) => v?.active !== false && v?.title !== 'default'
	)
	return live.length >= 2 ? live : []
}

/** The most of a variant one stepper can ask for: its stock when it is tracked and not sold past zero. */
export function variantCap(v: MixVariant | null | undefined): number {
	if (!v || v.active === false) return 0
	if (v.manageInventory === false || v.allowBackorder === true) return MAX_QTY
	return Math.min(MAX_QTY, Math.max(0, Math.floor(Number(v.stock) || 0)))
}

/** The units a mix adds up to. */
export function mixTotal(qty: Record<string, number>): number {
	return Object.values(qty).reduce((n, q) => n + (Number(q) > 0 ? Number(q) : 0), 0)
}
