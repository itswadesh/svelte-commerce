/**
 * Freshchat and JivoChat (GoCommerce D458), loaded the way their own install code does, around only
 * the IDs the store pasted in the panel. As documented on 7 Dec 2026:
 * - Freshchat, https://developers.freshchat.com/web-sdk/ : `<host>/js/widget.js`, then
 *   `window.fcWidget.init({ token, host })`. The host defaults to https://wchat.freshchat.com.
 * - JivoChat, https://www.jivochat.com/help/installation/find-code.html : `//code.jivosite.com/widget/<widget ID>`.
 *
 * One third-party chat bubble at a time, all in the same corner, among these and Intercom, Zoho
 * SalesIQ and Zendesk below: see pickChatWidget. ShopNx Chat and the WhatsApp button are not part of it.
 */
import { validBotId } from './botpenguin'

export const FRESHCHAT_DEFAULT_HOST = 'https://wchat.freshchat.com'
export const JIVO_SRC = 'https://code.jivosite.com/widget/'
const FRESHCHAT_SCRIPT_ID = 'Freshchat-js-sdk'
const JIVO_SCRIPT_ID = 'jivo-widget-js'

/** A UUID token and an https freshchat.com host, or null: nothing else goes into the page. */
export function validFreshchat(token: unknown, host: unknown): { token: string; host: string } | null {
	const t = String(token ?? '').replace(/\s+/g, '')
	const raw = String(host ?? '').replace(/\s+/g, '').replace(/\/$/, '').toLowerCase()
	const h = raw === '' ? FRESHCHAT_DEFAULT_HOST : raw.startsWith('https://') ? raw : 'https://' + raw
	if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(t)) return null
	if (!/^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.freshchat\.com$/.test(h)) return null
	return { token: t, host: h }
}

export function validJivoId(id: unknown): string | null {
	const s = String(id ?? '').replace(/\s+/g, '')
	return /^[A-Za-z0-9]{6,32}$/.test(s) ? s : null
}

type FreshchatWindow = Window & { fcWidget?: { init: (o: { token: string; host: string }) => void } }

/** Adds Freshchat's script once and starts the messenger when it has loaded. */
export function loadFreshchat(token: string, host: string | undefined, doc: Document = document): boolean {
	const v = validFreshchat(token, host)
	if (!v || doc.getElementById(FRESHCHAT_SCRIPT_ID)) return false
	const s = doc.createElement('script')
	s.id = FRESHCHAT_SCRIPT_ID
	s.src = v.host + '/js/widget.js'
	s.async = true
	s.onload = () => (doc.defaultView as FreshchatWindow | null)?.fcWidget?.init({ token: v.token, host: v.host })
	doc.head.appendChild(s)
	return true
}

/** Adds JivoChat's script once; it reads nothing but its own address. */
export function loadJivo(widgetId: string, doc: Document = document): boolean {
	const id = validJivoId(widgetId)
	if (!id || doc.getElementById(JIVO_SCRIPT_ID)) return false
	const s = doc.createElement('script')
	s.id = JIVO_SCRIPT_ID
	s.src = JIVO_SRC + id
	s.async = true
	doc.body.appendChild(s)
	return true
}

type ChatPlugins = {
	botpenguin?: { active?: boolean; botId?: string }
	freshchat?: { active?: boolean; token?: string; host?: string }
	jivochat?: { active?: boolean; widgetId?: string }
	[plugin: string]: unknown
}

export type ChatWidget =
	| { kind: 'botpenguin'; botId: string }
	| { kind: 'freshchat'; token: string; host: string }
	| { kind: 'jivochat'; widgetId: string }
	| { kind: ChatVendor; id: string }

/**
 * The one third-party chat to show, or null: BotPenguin, Freshchat, JivoChat, Intercom, Zoho
 * SalesIQ, then Zendesk. The storefront is not told when each was switched on, so this fixed order
 * stands in for "the first one switched on"; the panel's Plugins screen names the same one
 * (gocommerce admin/src/lib/chat-bubble.js), so the two orders must match.
 */
export function pickChatWidget(plugins: ChatPlugins | null | undefined): ChatWidget | null {
	const botId = plugins?.botpenguin?.active ? validBotId(plugins.botpenguin.botId) : null
	if (botId) return { kind: 'botpenguin', botId }
	const fc = plugins?.freshchat?.active ? validFreshchat(plugins.freshchat.token, plugins.freshchat.host) : null
	if (fc) return { kind: 'freshchat', ...fc }
	const widgetId = plugins?.jivochat?.active ? validJivoId(plugins.jivochat.widgetId) : null
	if (widgetId) return { kind: 'jivochat', widgetId }
	const [first] = Object.entries(enabledChats(plugins)) as [ChatVendor, string][]
	return first ? { kind: first[0], id: first[1] } : null
}

/**
 * Intercom, Zoho SalesIQ and Zendesk's Web Widget (GoCommerce D461), loaded the way BotPenguin is
 * (D411): each the vendor's own install code around the store's one ID, after the page is idle,
 * never on checkout, payment or order pages. The connector hands each over as
 * store.plugins.<name> = { active, id }.
 */

export type ChatVendor = 'intercom' | 'zoho' | 'zendesk'

// The ID goes into a script address, so its shape is checked against the vendor's, never trusted.
// SalesIQ's may be the script's whole address, on one of Zoho's own data-centre hosts.
const ZOHO_URL = /^https:\/\/salesiq\.zohopublic\.(com|in|eu|com\.au|jp|ca|sa)\/widget\?wc=/i
const SOURCES: Record<ChatVendor, { plugin: string; id: RegExp }> = {
	intercom: { plugin: 'intercom', id: /^[a-z0-9]{6,12}$/ },
	zoho: { plugin: 'zohoSalesiq', id: /^(https:\/\/salesiq\.zohopublic\.(com|in|eu|com\.au|jp|ca|sa)\/widget\?wc=)?(siq)?[0-9a-f]{20,100}$/i },
	zendesk: { plugin: 'zendeskChat', id: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i }
}

export type ChatIds = Partial<Record<ChatVendor, string>>

/** The chats this store switched on with a well-formed ID. Nothing else is ever loaded. */
export function enabledChats(plugins: Record<string, any> | null | undefined): ChatIds {
	const out: ChatIds = {}
	for (const [vendor, source] of Object.entries(SOURCES) as [ChatVendor, (typeof SOURCES)[ChatVendor]][]) {
		const p = plugins?.[source.plugin]
		const id = String(p?.id ?? '').replace(/\s+/g, '')
		if (p?.active && source.id.test(id)) out[vendor] = id
	}
	return out
}

function addScript(doc: Document, id: string, src: string) {
	if (doc.getElementById(id)) return
	const s = doc.createElement('script')
	s.id = id
	s.async = true
	s.src = src
	doc.body.appendChild(s)
}

/** Runs one vendor's install code with the store's ID. Call only with an ID from enabledChats. */
export function loadChat(vendor: ChatVendor, id: string, doc: Document = document): void {
	const w = doc.defaultView as any
	if (vendor === 'intercom') {
		// https://developers.intercom.com/installing-intercom/web/installation — the queue Intercom's
		// snippet defines, then its widget script.
		w.intercomSettings = { api_base: 'https://api-iam.intercom.io', app_id: id }
		if (typeof w.Intercom !== 'function') {
			const i: any = function (...args: unknown[]) {
				i.q.push(args)
			}
			i.q = []
			i.c = (args: unknown[]) => i.q.push(args)
			w.Intercom = i
		}
		addScript(doc, 'intercom-widget', 'https://widget.intercom.io/widget/' + id)
	} else if (vendor === 'zoho') {
		// SalesIQ › Settings › Brands › Installation › Website: $zoho.salesiq, then the widget script.
		w.$zoho = w.$zoho || {}
		w.$zoho.salesiq = w.$zoho.salesiq || { ready() {} }
		addScript(doc, 'zsiqscript', ZOHO_URL.test(id) ? id : 'https://salesiq.zohopublic.com/widget?wc=' + id)
	} else {
		// Zendesk Admin › Channels › Messaging (or Web Widget): the snippet, with its own id.
		addScript(doc, 'ze-snippet', 'https://static.zdassets.com/ekr/snippet.js?key=' + id)
	}
}
