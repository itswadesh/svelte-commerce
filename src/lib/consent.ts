// The shopper's cookie choice, in one place: what the banner saves, and what every tag, pixel and
// Klaviyo ask before they run.
//
// Nothing that tracks runs before the shopper says yes, wherever they are. Europe's rules have
// always asked for that, and India's DPDP Act asks for consent given by a clear act, so the old
// split by time zone (opt-in in Europe, on by default elsewhere) is gone: no choice is a "no".
//
// Two kinds, named as Google's consent mode names them, since app.html hands the same choice to
// Google before any tag loads: `analytics_storage` (visit statistics: GA4, Clarity, Hotjar,
// Mixpanel, Tag Manager) and `ad_storage` (marketing: ad pixels and Klaviyo). What the store needs
// to work (the bag, sign-in, this choice itself) is never asked about.

export type ConsentKind = 'ad_storage' | 'analytics_storage'
export type Consent = Record<ConsentKind, 'granted' | 'denied'>

export const CONSENT_KEY = 'user_consent'

// The choice made on this page view in a browser that refused to store it: it still holds until
// the page goes, it just is not remembered.
let current: Consent | null = null

const ANSWER = (v: unknown): v is 'granted' | 'denied' => v === 'granted' || v === 'denied'

/**
 * A saved choice, or null when there is none or it cannot be read. An unreadable one is no choice,
 * so nothing runs on it and the banner asks again.
 */
export function parseConsent(raw: string | null | undefined): Consent | null {
	try {
		const saved = JSON.parse(raw || 'null')
		if (!saved || typeof saved !== 'object' || !ANSWER(saved.ad_storage) || !ANSWER(saved.analytics_storage)) return null
		return { ad_storage: saved.ad_storage, analytics_storage: saved.analytics_storage }
	} catch {
		return null
	}
}

/** Only a saved "yes" for this kind allows it. No choice, or one that cannot be read, is a no. */
export function consentAllows(kind: ConsentKind, savedConsent: string | null | undefined): boolean {
	return parseConsent(savedConsent)?.[kind] === 'granted'
}

/** The raw choice this browser holds: this page view's, else the saved one. */
export function savedConsent(): string | null {
	if (current) return JSON.stringify(current)
	try {
		return localStorage.getItem(CONSENT_KEY)
	} catch {
		return null /* storage blocked: no saved choice */
	}
}

/** Whether the shopper has said yes to this kind, on this page or before. */
export const allowed = (kind: ConsentKind) => consentAllows(kind, savedConsent())

/**
 * Records a choice and tells everything waiting on it: Google's consent mode, then the tags,
 * Klaviyo and attribution through `consentchange`. A kind refused loses its cookies at once. Each of those decides for itself what a choice
 * taken back means; a tag already running cannot be unloaded, so they start the page again without it.
 */
export function saveConsent(settings: Consent): void {
	const choice: Consent = { ad_storage: settings.ad_storage, analytics_storage: settings.analytics_storage }
	current = null
	try {
		localStorage.setItem(CONSENT_KEY, JSON.stringify(choice))
	} catch {
		current = choice /* storage blocked: the choice still applies to this page view */
	}
	// A no removes what an earlier yes left behind, whether or not a tag runs on this page.
	for (const kind of ['ad_storage', 'analytics_storage'] as const) if (choice[kind] === 'denied') forgetTrackingCookies(kind)
	announce(choice)
}

/** Hands a choice to Google's consent mode, then to everything listening for `consentchange`. */
function announce(choice: Consent): void {
	const gtag = (window as any).gtag
	if (typeof gtag === 'function') {
		gtag('consent', 'update', {
			ad_storage: choice.ad_storage,
			ad_user_data: choice.ad_storage,
			ad_personalization: choice.ad_storage,
			analytics_storage: choice.analytics_storage,
			personalization_storage: choice.analytics_storage
		})
	}
	window.dispatchEvent(new CustomEvent('consentchange', { detail: { ...choice } }))
}

/**
 * A choice made in another tab of the same store reaches this one: the browser tells every other
 * tab when `user_consent` changes, and this tab passes it on as if made here, so a yes taken back
 * there stops the tags here too. A choice removed or unreadable counts as a no.
 */
export function onConsentFromOtherTabs(e: StorageEvent): void {
	if (e.key !== CONSENT_KEY && e.key !== null) return
	announce(parseConsent(e.newValue) ?? { ad_storage: 'denied', analytics_storage: 'denied' })
}
if (typeof window !== 'undefined') window.addEventListener('storage', onConsentFromOtherTabs)

/**
 * Runs `start` once this kind is allowed, now or when the shopper chooses. `start` may return a
 * cleanup. `withdrawn` runs when a yes is taken back after `start` ran. Returns a stop.
 */
export function whenAllowed(kind: ConsentKind, start: () => void | (() => void), withdrawn: () => void = () => {}): () => void {
	let cleanup: void | (() => void)
	let started = false
	const check = (raw: string | null) => {
		const yes = consentAllows(kind, raw)
		if (yes && !started) {
			started = true
			cleanup = start()
		} else if (!yes && started) {
			started = false
			cleanup?.()
			cleanup = undefined
			withdrawn()
		}
	}
	const onChoice = (e: Event) => check(JSON.stringify((e as CustomEvent).detail ?? null))
	check(savedConsent())
	window.addEventListener('consentchange', onChoice)
	return () => {
		window.removeEventListener('consentchange', onChoice)
		cleanup?.()
	}
}

// The cookies the store's tags set on its own address, by kind: what a yes taken back removes, so
// a pixel's ID does not outlive the yes it was set under (Meta's _fbp would otherwise still reach
// the server's Conversions API with the next order).
const TRACKING_COOKIES: Record<ConsentKind, RegExp> = {
	ad_storage: /^(_fbp|_fbc|_gcl_\w+|_ttp|_pin_unauth|_pinterest_\w+|_scid\w*|_uetsid|_uetvid|cto_\w+|__kla_id)$/,
	analytics_storage: /^(_ga|_ga_\w+|_gid|_clck|_clsk|_hj\w+|mp_\w+)$/
}

/** Removes this kind's tracking cookies from the store's address and its parent domains. */
export function forgetTrackingCookies(kind: ConsentKind): void {
	if (typeof document === 'undefined') return
	const parts = location.hostname.split('.')
	const domains = ['', ...parts.slice(0, -1).map((_, i) => '; domain=.' + parts.slice(i).join('.'))]
	for (const pair of document.cookie.split(';')) {
		const name = pair.split('=')[0].trim()
		if (!TRACKING_COOKIES[kind].test(name)) continue
		for (const domain of domains) document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${domain}`
	}
}
