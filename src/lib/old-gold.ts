// The old-gold enquiry (GoCommerce D575): a shopper asks a jeweller about exchanging or selling old
// gold or silver. The checks mirror the engine's ext/contact, so a form that passes here is one the
// engine takes; the engine still checks everything. Nothing here prices anything.

export type OldGoldForm = {
	metal: string
	grams: string
	purity: string
	item_type: string
	name: string
	phone: string
	email: string
	body: string
}

export type OldGoldField = keyof OldGoldForm

export const ITEM_TYPES = ['Chain', 'Ring', 'Bangle', 'Earrings', 'Necklace', 'Anklets', 'Coins', 'Other'] as const

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE = /^[0-9+\-().\s]+$/
const chars = (s: string) => Array.from(s.trim()).length

/** The grams as the engine reads them: a comma is a decimal point. NaN when it is not a number. */
export const gramsOf = (s: string) => (/^\s*\d+([.,]\d+)?\s*$/.test(s) ? Number(s.trim().replace(',', '.')) : NaN)

/** What is wrong with each field, in words that say what to do; an empty string is fine. */
export function oldGoldErrors(f: OldGoldForm): Record<OldGoldField, string> {
	const g = gramsOf(f.grams)
	const phone = f.phone.trim()
	const email = f.email.trim()
	return {
		metal: f.metal === 'gold' || f.metal === 'silver' ? '' : 'Choose gold or silver',
		grams: !f.grams.trim() ? 'Enter the weight in grams, a guess is fine' : !(g >= 0.01 && g <= 100_000) ? 'Enter the weight as a number of grams, like 12.5' : '',
		purity: chars(f.purity) > 80 ? 'Keep the purity short, like 22K' : '',
		item_type: !f.item_type.trim() ? 'Choose what the piece is' : chars(f.item_type) > 80 ? 'Keep it short: 80 characters at most' : '',
		name: !f.name.trim() ? 'Enter your name' : chars(f.name) > 200 ? 'Your name is too long: 200 characters at most' : '',
		phone: phone && !PHONE.test(phone) ? 'A phone number is digits, spaces and + - ( ) only' : !phone && !email ? 'Enter a phone number or an email, so the shop can reply' : '',
		email: email && !EMAIL.test(email) ? 'Check the email address: it should look like name@example.com' : '',
		body: chars(f.body) > 5000 ? 'The message is too long: 5,000 characters at most' : ''
	}
}

/** The size a photo is drawn at so its longer side is at most `max`; a smaller one keeps its size. */
export function fitWithin(width: number, height: number, max = 1600): { width: number; height: number } {
	const k = Math.min(1, max / Math.max(width, height))
	return { width: Math.round(width * k), height: Math.round(height * k) }
}

/**
 * The photo, redrawn as a JPEG of at most 1600 px a side: a phone's 5 MB picture leaves as a few
 * hundred kilobytes, inside the engine's 3 MB, and its location data stays behind. Null when the
 * browser cannot read it.
 */
export async function lightPhoto(file: File): Promise<Blob | null> {
	try {
		const bitmap = await createImageBitmap(file)
		const size = fitWithin(bitmap.width, bitmap.height)
		const canvas = document.createElement('canvas')
		canvas.width = size.width
		canvas.height = size.height
		canvas.getContext('2d')?.drawImage(bitmap, 0, 0, size.width, size.height)
		bitmap.close()
		return await new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.82))
	} catch {
		return null
	}
}

/** Which field a refusal from the engine is about, from its own words. */
export function fieldOfRefusal(message: string): OldGoldField | '' {
	const m = message.toLowerCase()
	if (/\bmetal\b/.test(m)) return 'metal'
	if (/weight|grams/.test(m)) return 'grams'
	if (/\bitem\b/.test(m)) return 'item_type'
	if (/phone/.test(m)) return 'phone'
	if (/email/.test(m)) return 'email'
	if (/\bname\b/.test(m)) return 'name'
	if (/message/.test(m)) return 'body'
	return ''
}
