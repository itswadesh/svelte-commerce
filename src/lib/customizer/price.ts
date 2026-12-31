/**
 * What a design adds to the price, as the editor shows it before saving: each side the design puts
 * anything on, or each position with words, adds its charge (D630). The engine adds them up again
 * and its sum is the one charged; a sum it answers that differs is shown before anything is added.
 */
import { usedSides, type Charge, type CustomizerSetup, type Draft } from './document'
import { trimLine } from './engraving'

export type ChargeLine = { key: string; label: string; amount: number }

const amountOf = (c: Charge) => (c && c.amount > 0 ? c.amount : 0)

/** "Back print" for a side, "Inside the band engraving" for a position: one line each, free ones left out. */
export function printCharges(setup: Pick<CustomizerSetup, 'sides'>, draft: Draft): ChargeLine[] {
	return usedSides(setup, draft)
		.filter((s) => amountOf(s.charge) > 0)
		.map((s) => ({ key: s.key, label: `${s.label} print`, amount: amountOf(s.charge) }))
}

/** The positions that have words, in the setup's order. */
export function engravedPositions(setup: Pick<CustomizerSetup, 'positions'>, words: Record<string, readonly string[]>) {
	return setup.positions.filter((p) => (words[p.key] ?? []).some((l) => trimLine(l) !== ''))
}

export function engravingCharges(setup: Pick<CustomizerSetup, 'positions'>, words: Record<string, readonly string[]>): ChargeLine[] {
	return engravedPositions(setup, words)
		.filter((p) => amountOf(p.charge) > 0)
		.map((p) => ({ key: p.key, label: `${p.label} engraving`, amount: amountOf(p.charge) }))
}

/** Rounded to the currency's hundredths, as the product page's own figures are. */
export const sumCharges = (lines: readonly ChargeLine[]) => Math.round(lines.reduce((n, l) => n + l.amount, 0) * 100) / 100

/** One unit's price: the variant's, the design's charge and each ticked add-on's (with its own design charge). */
export function designedTotal(unitPrice: number, charge: number, addOns: readonly { price: number }[] = []): number {
	const sum = addOns.reduce((n, a) => n + (Number(a.price) || 0), (Number(unitPrice) || 0) + (Number(charge) || 0))
	return Math.round(sum * 100) / 100
}
