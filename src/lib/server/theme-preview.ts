/**
 * A theme preview that lasts the whole visit (owner, 21 Dec 2026: "when user clicks preview theme
 * button ... it must open the entire site in another tab with that theme applied (temp)").
 *
 * The panel opens `/?theme_preview=<key>`, where the key is the engine's short-lived preview key for a
 * premium theme (GoCommerce D417, half an hour). This server keeps the key in a cookie of that browser
 * alone and sends it on to a clean address, so every page the tab opens reads the theme settings, the
 * home page and the store theme through the key instead of what is published. Nothing is saved anywhere
 * and no other visitor's page changes:
 *  - the engine decides what a key shows; an unknown or expired key is refused there, and the visit then
 *    falls back to the published theme and the cookie is dropped (the layout load);
 *  - the cookie is not on the page cache's list (html-cache.ts), so a previewing visitor is never served
 *    a kept page nor fills one, and every previewed page says `private, no-store` and `noindex`;
 *  - `?theme_preview=off` (the bar's Exit link) ends it at once.
 */
import type { Cookies } from '@sveltejs/kit'

export const THEME_PREVIEW_PARAM = 'theme_preview'
export const THEME_PREVIEW_COOKIE = 'gc_theme_preview'
// The engine's preview keys are 24 random bytes in unpadded base64url (32 characters); a little room
// either side, and nothing that could carry anything else.
const KEY = /^[A-Za-z0-9_-]{20,64}$/
// The engine's key lasts thirty minutes; the cookie never outlives it by more than that.
const MAX_AGE = 30 * 60

/** A key shaped like the engine's, or null. */
export function themePreviewKey(value: string | null | undefined): string | null {
	const key = (value ?? '').trim()
	return KEY.test(key) ? key : null
}

const cookieOptions = (url: URL) => ({
	path: '/',
	httpOnly: true,
	secure: url.protocol === 'https:',
	sameSite: 'lax' as const
})

type StartEvent = { url: URL; request: Request; cookies: Pick<Cookies, 'serialize'> }

/**
 * The answer to an address carrying `theme_preview`: a redirect to the same address without it that
 * sets the cookie for a well-formed key, or drops it for `off` and anything else. Null when the
 * parameter is absent, so the request goes on as usual. Only a GET is redirected.
 */
export function startThemePreview(event: StartEvent): Response | null {
	if (event.request.method !== 'GET' || !event.url.searchParams.has(THEME_PREVIEW_PARAM)) return null
	const key = themePreviewKey(event.url.searchParams.get(THEME_PREVIEW_PARAM))
	const clean = new URL(event.url)
	clean.searchParams.delete(THEME_PREVIEW_PARAM)
	const headers = new Headers({ location: clean.pathname + clean.search, 'cache-control': 'no-store', 'x-robots-tag': 'noindex' })
	const options = cookieOptions(event.url)
	headers.append(
		'set-cookie',
		key
			? event.cookies.serialize(THEME_PREVIEW_COOKIE, key, { ...options, maxAge: MAX_AGE })
			: event.cookies.serialize(THEME_PREVIEW_COOKIE, '', { ...options, maxAge: 0 })
	)
	return new Response(null, { status: 303, headers })
}

/** The preview key this visitor holds, or null. */
export function themePreviewFrom(cookies: Pick<Cookies, 'get'>): string | null {
	return themePreviewKey(cookies.get(THEME_PREVIEW_COOKIE))
}

/** Ends the visit's preview: for a key the engine refused. */
export function endThemePreview(event: { url: URL; cookies: Pick<Cookies, 'delete'> }) {
	try {
		event.cookies.delete(THEME_PREVIEW_COOKIE, cookieOptions(event.url))
	} catch {
		// Headers already sent: the key is refused again on the next page.
	}
}

type ThemeHook = { getThemeSettings?: (args?: { preview?: string }) => Promise<{ preview?: boolean; settings?: Record<string, unknown> | null } | null> }

/**
 * The theme settings a preview key shows, read fresh, or null when the engine does not accept the key
 * (unknown, expired, the theme editor switched off) or the connector cannot ask. Reached with
 * Reflect.get for the reason the home page's load gives.
 */
export async function previewThemeSettings(services: object, key: string): Promise<Record<string, unknown> | null> {
	const layouts = Reflect.get(services, 'layoutService') as ThemeHook | undefined
	if (typeof layouts?.getThemeSettings !== 'function') return null
	try {
		const out = await layouts.getThemeSettings({ preview: key })
		return out?.preview ? (out.settings ?? {}) : null
	} catch {
		return null
	}
}
