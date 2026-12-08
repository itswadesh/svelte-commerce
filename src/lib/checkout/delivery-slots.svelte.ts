// Delivery slots (GoCommerce D435): what the engine offers the PIN code on the bag's address. Kept
// here rather than in the picker so the payment step's other half (the one-page checkout draws
// it twice) can hold "Place order" back until a slot is chosen. Written only in the browser, from
// the picker's effect, so a server render never shares one shopper's offer with another.

export type Slot = { date: string; window: string; label: string }

export const slotOffer = $state<{ required: boolean; slots: Slot[]; loaded: boolean }>({ required: false, slots: [], loaded: false })

/** Why the order cannot go yet, or '' when it can: a slot is needed and none is chosen. */
export function slotBlocker(chosen: { date?: string; window?: string } | null | undefined, pickup = false) {
	if (pickup || !slotOffer.required) return ''
	if (!slotOffer.slots.length) return 'Every delivery slot for this PIN code is taken. Please try again later.'
	const ok = chosen && slotOffer.slots.some((s) => s.date === chosen.date && s.window === chosen.window)
	return ok ? '' : 'Choose a delivery slot to continue.'
}
