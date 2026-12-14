// Delivery plans (GoCommerce D579): milk, a tiffin or any daily item on chosen weekdays from a
// start date, paused and stopped from a private link. The checks mirror the engine's
// ext/delivery-plans, so a form that passes here is one the engine takes; the engine still checks
// everything. Nothing here takes a payment.

export type PlanForm = { quantity: number; days: number[]; start_on: string; name: string; email: string; phone: string; address: string }
export type PlanField = 'quantity' | 'days' | 'start_on' | 'name' | 'email' | 'phone' | 'address'

export type Plan = {
	product: string
	variant: string
	quantity: number
	days: number[]
	days_label: string
	start_on: string
	status: 'active' | 'cancelled'
	paused: string[]
	month: { month: string; deliveries: number; quantity: number; amount: { amount_minor: number; currency: string } }
}

/** ISO weekdays, Monday 1 to Sunday 7, as the engine numbers them. */
export const WEEKDAYS = [
	[1, 'Mon'],
	[2, 'Tue'],
	[3, 'Wed'],
	[4, 'Thu'],
	[5, 'Fri'],
	[6, 'Sat'],
	[7, 'Sun']
] as const

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE = /^[0-9+\-().\s]+$/

/** A date `days` after `from` as YYYY-MM-DD, in the shopper's own calendar. */
export function isoDay(days: number, from = new Date()): string {
	const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + days)
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** What is wrong with each field, in words that say what to do; an empty string is fine. */
export function planErrors(f: PlanForm, today = new Date()): Record<PlanField, string> {
	const phone = f.phone.trim()
	return {
		quantity: Number.isInteger(f.quantity) && f.quantity >= 1 && f.quantity <= 100 ? '' : 'Choose how many, from 1 to 100',
		days: f.days.length ? '' : 'Choose at least one day',
		start_on: !f.start_on
			? 'Choose the first day'
			: f.start_on < isoDay(1, today)
				? 'The first delivery can be tomorrow at the earliest'
				: f.start_on > isoDay(183, today)
					? 'Start within the next six months'
					: '',
		name: f.name.trim() ? '' : 'Enter your name',
		email: !f.email.trim()
			? 'Enter your email: your plan link is sent there'
			: EMAIL.test(f.email.trim())
				? ''
				: 'Check the email address: it should look like name@example.com',
		phone: !phone ? 'Enter a phone number for the delivery' : PHONE.test(phone) ? '' : 'A phone number is digits, spaces and + - ( ) only',
		address: !f.address.trim() ? 'Enter where to deliver' : f.address.length > 1000 ? 'Keep the address under 1,000 characters' : ''
	}
}

/** A YYYY-MM-DD date as a shopper reads it: "Tue, 16 Dec". */
export function dayName(iso: string): string {
	const [y, m, d] = iso.split('-').map(Number)
	return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
}
