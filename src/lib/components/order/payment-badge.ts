/**
 * Whether an order in My Orders shows its payment badge. A cancelled order shows only its Cancelled
 * badge: "Payment: Pending" beside it reads as money still owed, which it is not (owner, 18 Dec 2026).
 */
export function showsPaymentBadge(status: string | null | undefined): boolean {
	const s = String(status ?? '').trim().toLowerCase()
	return s !== 'cancelled' && s !== 'canceled'
}
