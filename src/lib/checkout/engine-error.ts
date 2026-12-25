/**
 * What a shopper reads when checkout fails.
 *
 * The GoCommerce connector throws a GoCommerceError carrying the engine's envelope,
 * `{"error":{"code","message"}}`: `status`, `code` and `message`. The engine hides its own words on
 * any 5xx (the message is always "internal error", D86), and a gateway that turns the store's keys
 * away answers 502 `payment_provider_refused` (GoCommerce #860). Shown as it came, that read
 * "internal error", or "The commerce engine answered 502." when a proxy answered with no envelope,
 * and the shopper never learned they could simply pay another way (Cashfree keys rejected on a
 * live store, Dec 2026).
 *
 * So: a refused gateway gets its own sentence, any other envelope keeps the engine's sentence, and
 * the connector's plumbing text (engine URLs, raw HTML from a proxy, status numbers) is never shown.
 */

export const PROVIDER_REFUSED = 'payment_provider_refused'

export const MESSAGES = {
	refused: "This payment method isn't available right now. Please choose another one, or try again later.",
	offline: "We couldn't reach the shop just now. Check your connection and try again.",
	generic: 'Your order could not be placed. Please try again.'
} as const

/** The parts of a thrown checkout error this module reads. */
export type EngineFailure = {
	/** The HTTP status, 0 when the engine was never reached, undefined for a local error. */
	status?: number
	/** The envelope's code, when there was an envelope. */
	code?: string
	message: string
}

export function readFailure(err: unknown): EngineFailure {
	if (!err || typeof err !== 'object') return { message: typeof err === 'string' ? err : '' }
	const e = err as { status?: unknown; code?: unknown; message?: unknown }
	return {
		status: typeof e.status === 'number' ? e.status : undefined,
		code: typeof e.code === 'string' && e.code ? e.code : undefined,
		message: typeof e.message === 'string' ? e.message.trim() : ''
	}
}

// The connector's own wording for a failure that has nothing to tell a shopper.
const NO_ENVELOPE = /^The commerce engine answered\b/i
const UNREACHABLE = /^Could not reach the commerce engine\b|^Failed to fetch$|NetworkError|Load failed|fetch failed/i
const MASKED = /^internal error$/i
const MARKUP = /<\s*[a-z!/]/i

/** The sentence to show a shopper for a checkout that failed with `err`. */
export function checkoutMessage(err: unknown): string {
	const { status, code, message } = readFailure(err)
	if (code === PROVIDER_REFUSED) return MESSAGES.refused
	if (status === 0 || UNREACHABLE.test(message)) return MESSAGES.offline
	if (!message || NO_ENVELOPE.test(message) || MASKED.test(message) || MARKUP.test(message)) return MESSAGES.generic
	// The engine replaces every 5xx message, so a coded 5xx has nothing more to say than the fallback.
	if (code && status !== undefined && status >= 500) return MESSAGES.generic
	// A local failure (a TypeError, say) is not the engine talking: its text means nothing to a shopper.
	if (status === undefined) return MESSAGES.generic
	// The engine writes its sentences in lower case, for logs; a shopper reads a sentence.
	return message.charAt(0).toUpperCase() + message.slice(1)
}

type Reporter = (problem: { message: string; code: string }) => void

/**
 * Wraps every method of the connector's checkout service that starts a payment (`checkout*` and
 * `place`), so each caller — core's PaymentModule as much as this project's own place-order.ts —
 * throws the shopper's sentence, and `report` hears it for the inline notice. The thrown error is
 * the same object, with its status, code and details, so a caller that reads them (a total that
 * moved, a key already used) still can. `clear` runs as each attempt starts.
 */
export function explainCheckoutErrors(proto: Record<string, unknown> | undefined, report: Reporter, clear: () => void) {
	if (!proto || (proto as { __explained?: boolean }).__explained) return
	Object.defineProperty(proto, '__explained', { value: true })
	for (const name of Object.getOwnPropertyNames(proto)) {
		if (name !== 'place' && !/^checkout[A-Z]|^checkout$/.test(name)) continue
		const original = proto[name]
		if (typeof original !== 'function') continue
		proto[name] = async function (this: unknown, ...args: unknown[]) {
			clear()
			try {
				return await original.apply(this, args)
			} catch (err) {
				const message = checkoutMessage(err)
				const code = readFailure(err).code ?? ''
				if (err && typeof err === 'object') {
					try {
						;(err as { message: string }).message = message
					} catch {
						// A frozen error keeps its own text; the notice still says the shopper's.
					}
				}
				report({ message, code })
				throw err
			}
		}
	}
}
