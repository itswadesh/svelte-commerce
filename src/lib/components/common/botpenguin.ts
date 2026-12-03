/**
 * BotPenguin's chatbot (GoCommerce D411): where it may load, and loading it the way BotPenguin's own
 * install code does — a script from its CDN whose text is the bot's IDs.
 */

export const BOTPENGUIN_SRC = 'https://cdn.botpenguin.com/botpenguin.js'
const SCRIPT_ID = 'BotPenguin-messenger-widget'

/** Pages where a shopper pays or hands over details: no chat widget over a payment form. */
const NO_CHAT = ['/checkout', '/payment', '/order', '/subscription-success']

export function chatAllowedOn(path: string): boolean {
	return !NO_CHAT.some((p) => path === p || path.startsWith(p + '/'))
}

/** Only BotPenguin's IDs ever go into the script: letters, numbers and up to three of them. */
export function validBotId(id: unknown): string | null {
	const s = String(id ?? '').replace(/\s+/g, '')
	return /^[A-Za-z0-9]{20,32}(,[A-Za-z0-9]{20,32}){0,2}$/.test(s) ? s : null
}

/** Adds BotPenguin's script once. Its text, the IDs, is what botpenguin.js reads to start the bot. */
export function loadBotPenguin(botId: string, doc: Document = document): boolean {
	const id = validBotId(botId)
	if (!id || doc.getElementById(SCRIPT_ID)) return false
	const s = doc.createElement('script')
	s.id = SCRIPT_ID
	s.src = BOTPENGUIN_SRC
	s.defer = true
	s.textContent = id
	doc.body.appendChild(s)
	return true
}
