/**
 * The phone menu's Quick links, without the rows the drawer already shows above them (owner, 21 Dec
 * 2026: "Home" appeared twice). A leaf that goes to the home page or to all products repeats the
 * fixed Home and All products rows; a parent always stays, since its level holds more. Each kept
 * row carries its index in the store's menu, which the drawer's level path is built from.
 */
const FIXED = new Set(['/', '/products'])

function pathOf(link: string): string {
	const raw = link.trim()
	if (!raw) return '/products' // the drawer sends a leaf with no link to all products
	try {
		const url = new URL(raw, 'https://store.invalid')
		if (url.origin !== 'https://store.invalid' || url.search || url.hash) return raw
		return url.pathname.replace(/\/+$/, '') || '/'
	} catch {
		return raw
	}
}

export function quickLinks<T>(menu: T[] | null | undefined, link: (row: T) => string, hasKids: (row: T) => boolean): { row: T; index: number }[] {
	return (menu ?? []).map((row, index) => ({ row, index })).filter(({ row }) => hasKids(row) || !FIXED.has(pathOf(link(row))))
}
