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
