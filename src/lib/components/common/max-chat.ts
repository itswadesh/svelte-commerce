/**
 * Max, our own chat helper (GoCommerce D419): where its script lives, and the settings the store's
 * page hands it. The widget reads window.MaxChat as it starts.
 */

// ShopNx Chat is served at chat.shopnx.in (Max decisions M7, M14).
export const MAX_WIDGET_SRC = 'https://chat.shopnx.in/widget.js'
const SCRIPT_ID = 'max-chat-widget'

export type MaxChatPlugin = { active?: boolean; welcome?: string; whatsapp?: string; phone?: string; email?: string; bot?: string }

export type MaxChatSettings = {
	platform: 'shopnx'
	welcome?: string
	whatsapp?: string
	phone?: string
	email?: string
	/** The store's chat ID, from its plugin settings. */
	bot?: string
	/** Where the widget reaches the store's engine on this origin: the connector's /backend pass-through. */
	base?: string
	addToBag: (variantId: string | number, product: { id?: string | number }) => Promise<void>
}

/** What the widget is told: only what the store set, and the storefront's own bag. */
export function maxChatSettings(plugin: MaxChatPlugin | undefined, addToBag: MaxChatSettings['addToBag'], base?: string): MaxChatSettings | null {
	if (!plugin?.active) return null
	const out: MaxChatSettings = { platform: 'shopnx', addToBag }
	// The storefront answers its own /api/* with pages, so without the pass-through every call 404s.
	if (base) out.base = base
	for (const k of ['welcome', 'whatsapp', 'phone', 'email', 'bot'] as const) if (plugin[k]) out[k] = plugin[k]
	return out
}

/** Adds Max's script once, after its settings are in place. */
export function loadMax(settings: MaxChatSettings, win: Window & { MaxChat?: MaxChatSettings } = window): boolean {
	const doc = win.document
	if (doc.getElementById(SCRIPT_ID)) return false
	win.MaxChat = settings
	const s = doc.createElement('script')
	s.id = SCRIPT_ID
	s.src = MAX_WIDGET_SRC
	s.defer = true
	doc.body.appendChild(s)
	return true
}
