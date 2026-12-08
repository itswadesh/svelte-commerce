// A buyer's answer to a failed delivery (GoCommerce D463), from the page's form to what the engine
// takes. The engine checks it again; this only spares the buyer a round trip for a field left empty.

export type Choice = 'reattempt' | 'address' | 'cancel'

export type DeliveryAnswer = {
	choice: Choice
	date?: string
	phone?: string
	address1?: string
	address2?: string
}

const field = (form: FormData, name: string) => String(form.get(name) ?? '').trim()

export function deliveryAnswer(form: FormData): DeliveryAnswer | { error: string } {
	const choice = field(form, 'choice')
	if (choice === 'cancel') return { choice }
	if (choice !== 'reattempt' && choice !== 'address') return { error: 'Choose what we should do.' }
	const out: DeliveryAnswer = { choice }
	const date = field(form, 'date')
	const phone = field(form, 'phone')
	if (date) out.date = date
	if (phone) out.phone = phone
	if (choice === 'address') {
		out.address1 = field(form, 'address1')
		if (!out.address1) return { error: 'Enter the new address.' }
		const line2 = field(form, 'address2')
		if (line2) out.address2 = line2
	}
	return out
}
