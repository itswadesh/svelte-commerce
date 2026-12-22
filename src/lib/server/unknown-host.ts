// Hosts the engine said have no store, remembered briefly so a crawler hammering an unknown host
// is answered without a store lookup each time. Bounded, so random Host headers cannot grow it.
const TTL_MS = 60_000
const MAX_HOSTS = 500
const unknown = new Map<string, number>()

export function isUnknownHost(host: string, now = Date.now()): boolean {
	const until = unknown.get(host)
	if (until === undefined) return false
	if (until <= now) {
		unknown.delete(host)
		return false
	}
	return true
}

export function rememberUnknownHost(host: string, now = Date.now()): void {
	if (unknown.size >= MAX_HOSTS) {
		for (const [key, until] of unknown) if (until <= now) unknown.delete(key)
		if (unknown.size >= MAX_HOSTS) unknown.delete(unknown.keys().next().value as string)
	}
	unknown.set(host, now + TTL_MS)
}

export function storeNotFoundResponse(): Response {
	return new Response('Store not found', {
		status: 404,
		headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }
	})
}
