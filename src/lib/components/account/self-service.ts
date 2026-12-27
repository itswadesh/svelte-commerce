// A shopper's own data download and account closing, for the backends whose connector can do
// them (the GoCommerce connector from 0.121). Read by capability, not by connector name: a
// connector without exportMyData() keeps the email-the-store page.

type AccountService = {
	exportMyData?: () => Promise<unknown>
	deleteUser?: (confirm?: { password?: string; code?: string }) => Promise<unknown>
	requestDeleteCode?: () => Promise<{ expiresInMinutes: number; phone: string }>
}

export function selfServiceAccounts(service: unknown): boolean {
	const s = service as AccountService | null | undefined
	return typeof s?.exportMyData === 'function' && typeof s?.requestDeleteCode === 'function'
}

export type CloseRefusal = { message: string; openOrders: string[]; needsEmail: boolean }

/** What a refused close says to the shopper, from the engine's error. */
export function closeAccountRefusal(err: unknown): CloseRefusal {
	const e = (err ?? {}) as { code?: string; message?: string; details?: { orders?: unknown } }
	if (e.code === 'orders_open') {
		const orders = Array.isArray(e.details?.orders) ? e.details.orders.map(String) : []
		return {
			message: 'Some of your orders are still on their way. Once they are delivered or cancelled you can close your account here.',
			openOrders: orders,
			needsEmail: false
		}
	}
	if (e.code === 'email_unverified') {
		return {
			message: 'Confirm your email address first, so the store knows the orders under it are yours.',
			openOrders: [],
			needsEmail: true
		}
	}
	return { message: e.message || 'Your account could not be closed. Please try again.', openOrders: [], needsEmail: false }
}

/** The file name a download is saved under: the store and the day, nothing about the shopper. */
export function myDataFileName(storeName: string | undefined, now = new Date()): string {
	const store = String(storeName || 'store')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
	return `my-data-${store || 'store'}-${now.toISOString().slice(0, 10)}.json`
}
