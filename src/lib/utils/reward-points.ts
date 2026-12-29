/**
 * Reward points (GoCommerce D454), as the connector's `userService.rewardPoints()` gives them.
 *
 * Every figure here is the engine's: the balance, what it is worth, what waits on a return window
 * and when it lapses. Nothing is worked out on this side, and what points pay at checkout is the
 * quote's `points`, never a sum made here.
 */

export type PointsEntry = {
	id: string
	kind: string
	points: number
	pending: boolean
	reason: string
	orderNo: string | null
	createdAt: string
}

export type PointsAccount = {
	on: boolean
	balance: number
	pending: number
	/** The balance at the store's rate, in major units; null while points cannot be spent. */
	value: number | null
	currency: string
	/** When the balance lapses if nothing is earned or spent before then; null when it does not. */
	expiresAt: string | null
	/** How many entries the history has in all, for paging. */
	total: number
	entries: PointsEntry[]
}

export type RewardPointsReader = (args?: { limit?: number; offset?: number }) => Promise<PointsAccount>

/** The connector's reader, or undefined on a backend that has no points. */
export function pointsReader(userService: unknown): RewardPointsReader | undefined {
	const fn = (userService as { rewardPoints?: unknown } | null | undefined)?.rewardPoints
	return typeof fn === 'function' ? (fn.bind(userService) as RewardPointsReader) : undefined
}

/**
 * Whether a points account has anything to show: the store has them on and the shopper has a
 * balance, points on the way, or a history. A store with points off shows nothing at all.
 */
export const pointsShown = (acct: PointsAccount | null | undefined): acct is PointsAccount =>
	!!acct?.on && (acct.balance > 0 || acct.pending > 0 || acct.entries.length > 0)

/** Whether checkout can offer to spend them: on, a balance, and a value the store has set. */
export const pointsSpendable = (acct: PointsAccount | null | undefined): acct is PointsAccount =>
	!!acct?.on && acct.balance > 0 && acct.value !== null && acct.value > 0

const KIND: Record<string, string> = {
	earn: 'Earned on an order',
	clawback: 'Taken back after a refund or return',
	redeem: 'Spent on an order',
	return: 'Given back from a cancelled order',
	adjust: 'Changed by the store',
	expire: 'Expired'
}

/** What one history row says: the store's own reason when it gave one, else what kind of change it was. */
export function entryLabel(e: Pick<PointsEntry, 'kind' | 'reason' | 'pending'>): string {
	if (e.reason?.trim()) return e.reason.trim()
	if (e.kind === 'earn' && e.pending) return 'On the way: earned on an order'
	return KIND[e.kind] ?? 'Points'
}

/** A whole count with its sign, in the Indian grouping the store's prices use: "+1,20,000", "−45". */
export const signedPoints = (n: number): string => (n < 0 ? '−' : '+') + Math.abs(n).toLocaleString('en-IN')

export const pointsCount = (n: number): string => `${n.toLocaleString('en-IN')} ${Math.abs(n) === 1 ? 'point' : 'points'}`

/** A day as the account's other pages print it, "5 Dec 2026"; empty for a date that does not read. */
export function pointsDay(at: string | null | undefined): string {
	if (!at) return ''
	const d = new Date(at)
	return isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}
