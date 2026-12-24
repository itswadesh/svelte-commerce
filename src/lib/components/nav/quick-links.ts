/**
 * The phone menu's Quick links, without the rows the drawer already shows above them (owner, 21 Dec
 * 2026: "Home" appeared twice). A leaf that goes to the home page or to all products repeats the
 * fixed Home and All products rows; a parent always stays, since its level holds more. Each kept
 * row carries its index in the store's menu, which the drawer's level path is built from.
 */
const FIXED = new Set(['/', '/products'])

function pathOf(link: string, host?: string): string {
	const raw = link.trim()
	if (!raw) return '/products' // the drawer sends a leaf with no link to all products
	try {
		const url = new URL(raw, 'https://store.invalid')
		const own = url.origin === 'https://store.invalid' || (!!host && url.host.toLowerCase() === host.toLowerCase())
		if (!own || url.search || url.hash) return raw
		return url.pathname.replace(/\/+$/, '') || '/'
	} catch {
		return raw
	}
}

export function quickLinks<T>(
	menu: T[] | null | undefined,
	link: (row: T) => string,
	hasKids: (row: T) => boolean,
	host?: string
): { row: T; index: number }[] {
	return (menu ?? []).map((row, index) => ({ row, index })).filter(({ row }) => hasKids(row) || !FIXED.has(pathOf(link(row), host)))
}

/**
 * The name for a fixed drawer row: the merchant's own menu item for the same path ("Shop" for
 * /products), else the built-in label. The desktop header shows the merchant's name, so the phone
 * menu has to agree (thecleanskinco, 24 Dec 2026). Only a leaf counts; a parent keeps its own row.
 */
export function fixedRowLabel<T extends { name?: string }>(
	menu: T[] | null | undefined,
	link: (row: T) => string,
	hasKids: (row: T) => boolean,
	path: '/' | '/products',
	fallback: string,
	host?: string
): string {
	const hit = (menu ?? []).find((row) => !hasKids(row) && pathOf(link(row), host) === path && row.name?.trim())
	return hit?.name?.trim() || fallback
}
