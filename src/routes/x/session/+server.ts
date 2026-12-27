import { json, type RequestHandler } from '@sveltejs/kit'
import { services } from 'kitcommerce.config'
import { keepSession, secureFor } from '$lib/server/shopper-session'

// The shopper's session, moved out of the page into this server's HttpOnly cookie and kept alive
// (shopper-session.ts). The layout calls it once on the first load after an older connector kept the
// token in localStorage, and about once a day after that.
//
// JSON only, from this site only: a cross-site page could otherwise sign a visitor in as an account of
// its choosing. A JSON body needs a preflight from another origin, which nothing here answers, and the
// Origin check covers a browser that sends one without.
// The host an Origin header names; `null` (a sandboxed frame) and anything unreadable name none.
const hostOf = (origin: string) => {
	try {
		return new URL(origin).host
	} catch {
		return ''
	}
}

export const POST: RequestHandler = async ({ request, cookies, url }) => {
	const origin = request.headers.get('origin')
	if ((origin && hostOf(origin) !== url.host) || !(request.headers.get('content-type') ?? '').includes('application/json')) {
		return json({ signedIn: false }, { status: 403 })
	}
	const body = (await request.json().catch(() => null)) as { token?: unknown } | null
	const carried = typeof body?.token === 'string' ? body.token.trim().slice(0, 512) : undefined
	const users = Reflect.get(services, 'userService') as { engine?: Parameters<typeof keepSession>[2] } | undefined
	const engine = typeof users?.engine === 'function' ? users.engine.bind(users) : undefined
	const { status, signedIn } = await keepSession(cookies, carried || undefined, engine, secureFor(url))
	return json({ signedIn }, { status, headers: { 'cache-control': 'no-store' } })
}
