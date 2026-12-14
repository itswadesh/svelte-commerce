// Work a page does not need to start, held until the main thread has a moment, so it stays out of
// the task that keeps a shopper's first taps waiting.

/** Runs `fn` once the browser is idle, or after `timeout` ms at most. Returns a cleanup that cancels it. */
export function whenIdle(fn: () => void, timeout = 2500): () => void {
	// The timeout matters: a busy main thread on a slow phone may never go idle on its own.
	// Called on `window`: a detached requestIdleCallback is an illegal invocation in some engines.
	if (typeof window.requestIdleCallback === 'function') {
		const id = window.requestIdleCallback(fn, { timeout })
		return () => window.cancelIdleCallback?.(id)
	}
	const t = setTimeout(fn, Math.min(timeout, 1500))
	return () => clearTimeout(t)
}
