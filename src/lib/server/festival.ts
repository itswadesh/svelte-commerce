/**
 * Festival Mode (GoCommerce ext/festival): the temporary festive look the engine says is live for a
 * store, read on every uncached render and drawn by FestivalBand.
 *
 * The engine resolves which pack wins; this file only fetches and checks what it says. Nothing the
 * engine sends is trusted as markup: a pack must be one this storefront has artwork for, colours must
 * be #RRGGBB, words are plain text of a bounded length, and the button's link is a collection path on
 * this store or nothing.
 *
 * Caching. The public answer is remembered per store for at most 30 s and never past the engine's next
 * start or end, so a boundary is never held. A preview is never remembered: it is read fresh with its
 * key on every page.
 *
 * Preview. The panel frames `/?festival_preview=<key>&editor=<origin>`. The key is kept in a cookie of
 * that browser only (partitioned under the panel when framed, so it never follows the merchant into
 * their own normal visits), every previewed page says `private, no-store` and `noindex`, and the cookie
 * is not on the page cache's list (html-cache.ts), so a previewing visitor neither reads nor fills a
 * kept page. A key the engine refuses (expired, another store's) ends the preview.
 */
import type { Cookies } from '@sveltejs/kit'

export const FESTIVAL_PREVIEW_PARAM = 'festival_preview'
export const FESTIVAL_PREVIEW_COOKIE = 'gc_festival_preview'
const KEY = /^[A-Za-z0-9_-]{20,64}$/
const MAX_AGE = 30 * 60
const TTL_MS = 30_000
const MAX_STORES = 1000

/** The packs this storefront has artwork for, by id and manifest version. */
export const KNOWN_PACKS: Record<string, number[]> = { diwali: [1], christmas: [1] }

export type FestivalManifest = {
	pack: 'diwali' | 'christmas'
	version: number
	campaign: string
	revision: number
	tokens: { band_bg: string; band_fg: string; accent: string; accent_fg: string; motif: string }
	motion: 'off' | 'subtle' | 'festive'
	locale: string
	greeting: string
	cta: string | null
	href: string | null
	endsAt: number
	/** When to ask again (ms since epoch): the next start or end, or null. */
	next: number | null
	preview: boolean
}

const HEX = /^#[0-9A-Fa-f]{6}$/
const HREF = /^\/collections\/[A-Za-z0-9][A-Za-z0-9_-]{0,120}$/
const PLAIN = /[<>{}\\]|https?:|javascript:|[\u0000-\u001f\u007f]/

function text(v: unknown, max: number): string | null {
	if (typeof v !== 'string') return null
	const s = v.trim()
	if (!s || [...s].length > max || PLAIN.test(s)) return null
	return s
}

function time(v: unknown): number | null {
	if (typeof v !== 'string') return null
	const t = Date.parse(v)
	return Number.isFinite(t) ? t : null
}

/** The next transition the engine named, whether or not anything is live: when to ask again. */
export function nextTransition(body: unknown): number | null {
	const raw = body as Record<string, unknown> | null | undefined
	const answer = (raw && typeof raw.data === 'object' && raw.data !== null ? raw.data : raw) as Record<string, unknown> | null | undefined
	return time(answer?.next_transition)
}

/** The engine's answer as the band draws it, or null for nothing live or anything not as it should be. */
export function festivalManifest(body: unknown): FestivalManifest | null {
	const raw = body as Record<string, unknown> | null | undefined
	const a = (raw && typeof raw.data === 'object' && raw.data !== null ? raw.data : raw) as Record<string, unknown> | null | undefined
	if (a?.active !== true) return null
	const pack = a.pack as string
	const version = Number(a.version)
	if (!KNOWN_PACKS[pack]?.includes(version)) return null
	const t = (a.tokens ?? {}) as Record<string, unknown>
	const tokens = {} as FestivalManifest['tokens']
	for (const k of ['band_bg', 'band_fg', 'accent', 'accent_fg', 'motif'] as const) {
		if (typeof t[k] !== 'string' || !HEX.test(t[k] as string)) return null
		tokens[k] = t[k] as string
	}
	const band = ((a.slots as Record<string, unknown> | undefined)?.band ?? {}) as Record<string, unknown>
	const greeting = text(band.greeting, 60)
	if (!greeting) return null
	const href = typeof band.href === 'string' && HREF.test(band.href) ? band.href : null
	const cta = href ? text(band.cta, 32) : null
	const endsAt = time(a.ends_at)
	if (endsAt === null) return null
	const motion = a.motion === 'off' || a.motion === 'festive' ? a.motion : 'subtle'
	const locale = typeof a.locale === 'string' && /^[a-z]{2}$/.test(a.locale) ? a.locale : 'en'
	return {
		pack: pack as FestivalManifest['pack'],
		version,
		campaign: typeof a.campaign === 'string' ? a.campaign.slice(0, 64) : '',
		revision: Number(a.revision) || 0,
		tokens,
		motion,
		locale,
		greeting,
		cta: cta && href ? cta : null,
		href: cta ? href : null,
		endsAt,
		next: time(a.next_transition),
		preview: a.preview === true
	}
}

type Remembered = { until: number; value: Promise<FestivalManifest | null> }
const remembered = new Map<string, Remembered>()

const trimmed = (engine: string) => engine.replace(/\/+$/, '')

/**
 * The store's live festive look, or null. Remembered per store until the earlier of 30 s and the
 * engine's next transition; given 1.5 s, so an engine that is slow or down shows the plain theme.
 */
export function festivalLook(
	engine: string | undefined,
	store: string | undefined,
	fetchFn: typeof fetch = fetch,
	now = Date.now()
): Promise<FestivalManifest | null> {
	if (!engine || !store) return Promise.resolve(null)
	const hit = remembered.get(store)
	if (hit && now < hit.until) return hit.value
	const entry: Remembered = { until: now + TTL_MS, value: Promise.resolve(null) }
	entry.value = fetchFn(`${trimmed(engine)}/x/festival`, { headers: { accept: 'application/json', 'x-store': store }, signal: AbortSignal.timeout(1500) })
		.then(async (res) => {
			if (!res.ok) return null
			const body = await res.json()
			const next = nextTransition(body)
			if (next !== null) entry.until = Math.min(entry.until, next)
			return festivalManifest(body)
		})
		.catch(() => null)
	if (remembered.size >= MAX_STORES) remembered.clear()
	remembered.set(store, entry)
	return entry.value
}

/** A preview key's look, read fresh: the manifest, `false` when the engine refused the key, or null. */
export async function festivalPreview(
	engine: string | undefined,
	store: string | undefined,
	key: string,
	fetchFn: typeof fetch = fetch
): Promise<FestivalManifest | null | false> {
	if (!engine || !store) return false
	try {
		const res = await fetchFn(`${trimmed(engine)}/x/festival?preview=${encodeURIComponent(key)}`, {
			headers: { accept: 'application/json', 'x-store': store },
			signal: AbortSignal.timeout(2500)
		})
		if (res.status === 404) return false
		if (!res.ok) return null
		return festivalManifest(await res.json())
	} catch {
		return null
	}
}

/** Forgets every remembered answer. For tests. */
export const forgetFestivalLooks = () => remembered.clear()

/** A key shaped like the engine's, or null. */
export function festivalPreviewKey(value: string | null | undefined): string | null {
	const key = (value ?? '').trim()
	return KEY.test(key) ? key : null
}

type PreviewEvent = { url: URL; request: Request; cookies: Pick<Cookies, 'get' | 'set' | 'delete'> }

function cookieOptions(url: URL) {
	const secure = url.protocol === 'https:' || url.hostname === 'localhost' || url.hostname === '127.0.0.1'
	// Framed by the panel on another site, the cookie must be SameSite=None to be sent at all, and
	// partitioned so it lives only under the panel's frame, never in the merchant's own visits.
	return secure
		? ({ path: '/', httpOnly: true, secure: true, sameSite: 'none', partitioned: true } as const)
		: ({ path: '/', httpOnly: true, secure: false, sameSite: 'lax' } as const)
}

/**
 * The preview key this request carries: from `festival_preview` in the address (kept in the cookie for
 * the rest of the visit), else the cookie. `festival_preview=off` ends it. Read from the request itself
 * rather than event.url, so the root layout does not re-run on every query change.
 */
export function festivalPreviewFrom(event: PreviewEvent): string | null {
	const url = new URL(event.request.url)
	if (url.searchParams.has(FESTIVAL_PREVIEW_PARAM)) {
		const key = festivalPreviewKey(url.searchParams.get(FESTIVAL_PREVIEW_PARAM))
		try {
			if (key) event.cookies.set(FESTIVAL_PREVIEW_COOKIE, key, { ...cookieOptions(event.url), maxAge: MAX_AGE })
			else event.cookies.delete(FESTIVAL_PREVIEW_COOKIE, cookieOptions(event.url))
		} catch {
			// Headers already sent: the address still carries the key for this page.
		}
		return key
	}
	return festivalPreviewKey(event.cookies.get(FESTIVAL_PREVIEW_COOKIE))
}

/** Ends the visit's preview: for a key the engine refused. */
export function endFestivalPreview(event: { url: URL; cookies: Pick<Cookies, 'delete'> }) {
	try {
		event.cookies.delete(FESTIVAL_PREVIEW_COOKIE, cookieOptions(event.url))
	} catch {
		// Headers already sent: the key is refused again on the next page.
	}
}

