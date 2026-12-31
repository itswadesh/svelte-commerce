// Pay by UPI (GoCommerce D277): the engine hands an unpaid order its payment as an NPCI upi:// link,
// the text its QR code holds. A shopper paying by hand needs the amount and the note from it, and
// the link itself says whether it may be offered as a one-tap button.

export type UpiLink = {
	/** The amount as a UPI app takes it, rupees with two decimals: "1249.00". Empty if the link has none. */
	amount: string
	/** The note the store matches the payment by, which is the order number. */
	note: string
	/**
	 * A merchant payment: it carries a category code (mc) and a reference (tr), which the engine adds
	 * only for a business UPI ID. UPI apps refuse a link that opens them with an amount for a personal
	 * ID ("declined for security reasons", T169), so only this one is worth a button; a personal ID
	 * is paid by scanning the QR code or by hand.
	 */
	oneTap: boolean
}

const AMOUNT = /^\d+(\.\d{1,2})?$/
const MERCHANT_CODE = /^\d{4}$/
// The code UPI uses for a person; a link carrying it is not a merchant payment.
const PERSON_CODE = '0000'

export function readUpiLink(url: string | null | undefined): UpiLink {
	const out: UpiLink = { amount: '', note: '', oneTap: false }
	const query = typeof url === 'string' && url.startsWith('upi://') ? url.indexOf('?') : -1
	if (query < 0) return out
	const params = new URLSearchParams(url!.slice(query + 1))
	const amount = params.get('am')?.trim() ?? ''
	if (AMOUNT.test(amount)) out.amount = amount
	out.note = params.get('tn')?.trim() ?? ''
	const mc = params.get('mc')?.trim() ?? ''
	out.oneTap = MERCHANT_CODE.test(mc) && mc !== PERSON_CODE && !!params.get('tr')?.trim()
	return out
}
