import { isOutOfStock } from '$lib/product/stock'

/** One choice in a look item's picker: a live variant, and whether any is left. */
export type LookChoice = { id: string; label: string; price: number | null; soldOut: boolean }

/** How a look item is bought: its live variants, what the picker asks for, and if it must ask. */
export type LookBuy = { choices: LookChoice[]; prompt: string; short: string; mustChoose: boolean; soldOut: boolean; from: number | null }

const list = (value: unknown): any[] => (Array.isArray(value) ? value : [])

/**
 * What a shopper picks before a look item goes in the bag. A product with one live variant (or none
 * listed) is added as it is; one with several asks which, by its own option names ("Choose colour
 * and size"), so a lehenga in five sizes is never added in the first size nobody chose. Sold-out
 * variants stay in the list, marked, so the shopper sees the size exists but is gone.
 */
export function lookBuy(product: any): LookBuy {
	const live = list(product?.variants).filter((v) => v && typeof v === 'object' && v.active !== false)
	const choices: LookChoice[] = live.map((v, i) => {
		const price = Number(v.price)
		return {
			id: String(v.id ?? i),
			label: String(
				v.title ||
					v.name ||
					list(v.options)
						.map((o) => o?.value)
						.filter(Boolean)
						.join(' / ') ||
					`Option ${i + 1}`
			),
			price: Number.isFinite(price) && price > 0 ? price : null,
			soldOut: isOutOfStock(v)
		}
	})
	const names = list(product?.options)
		.map((o) =>
			String(o?.name || o?.title || '')
				.trim()
				.toLowerCase()
		)
		.filter(Boolean)
	const prompt = names.length ? `Choose ${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]}` : 'Choose an option'
	// What the closed picker shows: short enough for a 200px box ("Colour / size").
	const short = names.length ? `${names[0][0].toUpperCase()}${names.slice(0, 2).join(' / ').slice(1)}` : 'Choose'
	const prices = choices.map((c) => c.price).filter((p): p is number => p !== null)
	const soldOut =
		product?.hasStock === false ||
		(live.length > 0 ? choices.every((c) => c.soldOut) : list(product?.variants).length > 0 || (product?.stock != null && isOutOfStock(product)))
	return {
		choices,
		prompt,
		short,
		mustChoose: choices.length > 1,
		soldOut,
		from: prices.length ? Math.min(...prices) : (product?.price ?? null)
	}
}

/**
 * The product as the bag's add takes it: the chosen variant first, since the add uses the first
 * one. With nothing chosen the product's first live variant that can be bought goes.
 */
export function withChoice(product: any, id: string | null): any {
	const variants = list(product?.variants)
	const chosen = id === null ? variants.find((v) => v?.active !== false && !isOutOfStock(v)) : variants.find((v, i) => String(v?.id ?? i) === id)
	if (!chosen || variants[0] === chosen) return product
	return { ...product, variants: [chosen, ...variants.filter((v) => v !== chosen)] }
}
