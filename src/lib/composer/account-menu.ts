/**
 * The store's account menu (GoCommerce D397): a menu the shop picks under Themes › Header › Account
 * menu, whose links a signed-in shopper sees under the built-in ones in the account dropdown. The
 * published header names it by handle; none named, none shown.
 */
import type { Chrome, ChromeMenu, ChromeMenuItem } from './site-chrome.js'

export type AccountLink = { name: string; link: string }

/** The handle the published header names, or null. */
export function accountMenuHandle(chrome: Chrome | null | undefined): string | null {
	const h = chrome?.header?.settings?.account_menu
	return typeof h === 'string' && h.trim() ? h.trim() : null
}

/** A site path or a web address; anything else (javascript:, data:, //host) is dropped. */
const SAFE_LINK = /^(\/(?!\/)|https?:\/\/)/i

/** The menu's links in order, its sub-links after their parent, each with a name and a safe link. */
export function accountLinks(menu: ChromeMenu | null | undefined): AccountLink[] {
	const out: AccountLink[] = []
	const walk = (items: ChromeMenuItem[] | undefined) => {
		for (const item of items ?? []) {
			const name = (item.name ?? '').trim()
			const link = (item.link ?? '').trim()
			if (name && SAFE_LINK.test(link)) out.push({ name, link })
			walk(item.items)
		}
	}
	walk(menu?.items)
	return out
}
