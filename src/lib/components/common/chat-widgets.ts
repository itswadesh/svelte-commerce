/**
 * Freshchat and JivoChat (GoCommerce D458), loaded the way their own install code does, around only
 * the IDs the store pasted in the panel. As documented on 7 Dec 2026:
 * - Freshchat, https://developers.freshchat.com/web-sdk/ : `<host>/js/widget.js`, then
 *   `window.fcWidget.init({ token, host })`. The host defaults to https://wchat.freshchat.com.
 * - JivoChat, https://www.jivochat.com/help/installation/find-code.html : `//code.jivosite.com/widget/<widget ID>`.
 *
 * One third-party chat bubble at a time, all in the same corner: BotPenguin first (the first one
 * added, D411), then Freshchat, then JivoChat. ShopNx Chat and the WhatsApp button are not part of it.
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
}

export type ChatWidget =
	| { kind: 'botpenguin'; botId: string }
	| { kind: 'freshchat'; token: string; host: string }
	| { kind: 'jivochat'; widgetId: string }

/** The one third-party chat to show, by the order above, or null. */
export function pickChatWidget(plugins: ChatPlugins | null | undefined): ChatWidget | null {
	const botId = plugins?.botpenguin?.active ? validBotId(plugins.botpenguin.botId) : null
	if (botId) return { kind: 'botpenguin', botId }
	const fc = plugins?.freshchat?.active ? validFreshchat(plugins.freshchat.token, plugins.freshchat.host) : null
	if (fc) return { kind: 'freshchat', ...fc }
	const widgetId = plugins?.jivochat?.active ? validJivoId(plugins.jivochat.widgetId) : null
	if (widgetId) return { kind: 'jivochat', widgetId }
	return null
}
