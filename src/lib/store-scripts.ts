// A store's own thank-you page code (GoCommerce D527): an affiliate or tracking snippet the store
// pasted into its Header and thank-you page scripts plugin, run once per order on the checkout
// success page with the order's number, total and currency filled in.

import { pageNonce } from '$lib/csp-nonce'

type AnyRec = Record<string, any>

// Each value is cut to characters that cannot end a quoted string or a script tag, so a value
// placed inside "…" or '…' in the store's code stays a value.
const safe = (v: unknown) => String(v ?? '').replace(/[^A-Za-z0-9._-]/g, '')

export function fillOrderCode(html: string, order: { orderNo?: unknown; total?: unknown; currency?: unknown }): string {
	const total = Number(order.total)
	const values: Record<string, string> = {
		order_number: safe(order.orderNo),
		order_id: safe(order.orderNo),
		total: Number.isFinite(total) ? total.toFixed(2) : '',
		currency: safe(order.currency).toUpperCase()
	}
	return html.replace(/\{\{\s*(order_number|order_id|total|currency)\s*\}\}/g, (_, k: string) => values[k])
}

// HTML put in with innerHTML never runs its scripts, so each <script> is made afresh, with the page's
// nonce so the Content-Security-Policy lets it run (csp-nonce.ts).
function run(html: string) {
	const tpl = document.createElement('template')
	tpl.innerHTML = html
	const nonce = pageNonce()
	for (const old of Array.from(tpl.content.querySelectorAll('script'))) {
		const s = document.createElement('script')
		for (const a of Array.from(old.attributes)) s.setAttribute(a.name, a.value)
		if (nonce) s.nonce = nonce
		s.text = old.text
		old.replaceWith(s)
	}
	document.body.append(tpl.content)
}

/** Runs the store's thank-you code once for this order, however often the page renders. */
export function runThankYouCode(html: string | undefined, purchase: AnyRec | null, currency?: string): void {
	if (!html || !purchase?.orderNo) return
	const key = `thankyou_code_${purchase.orderNo}`
	try {
		if (localStorage.getItem(key)) return
		localStorage.setItem(key, '1')
	} catch {
		/* storage blocked: run it */
	}
	try {
		run(fillOrderCode(html, { orderNo: purchase.orderNo, total: purchase.total, currency: purchase.currencyCode || currency }))
	} catch (err) {
		console.error('thank-you page code', err)
	}
}
