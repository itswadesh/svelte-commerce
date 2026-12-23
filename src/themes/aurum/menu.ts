import { safeHref } from '$lib/composer/helpers.js'

export type AurumLink = { name: string; href: string; children: { name: string; href: string }[] }
type Node = { name?: unknown; link?: unknown; slug?: unknown; items?: Node[]; children?: Node[] }

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
const href = (n: Node) => safeHref(n?.link) || (text(n?.slug) ? safeHref('/' + text(n.slug)) : '')

/**
 * The store's header menu (Site › Header) with its second level, for Aurum's menu row and its
 * dropdowns. Menu-builder nodes nest under `items`, category nodes under `children`. A node without
 * a name or a safe site link is left out.
 */
export function aurumMenu(store: { menu?: unknown } | null | undefined): AurumLink[] {
	const menu = (Array.isArray(store?.menu) ? store.menu : []).find((m: { menuId?: string }) => m?.menuId === 'header')
	const out: AurumLink[] = []
	for (const item of (Array.isArray(menu?.items) ? menu.items : []) as Node[]) {
		const name = text(item?.name)
		const link = href(item)
		if (!name || !link) continue
		const kids = (Array.isArray(item.items) && item.items.length ? item.items : Array.isArray(item.children) ? item.children : []) as Node[]
		const children = kids.map((k) => ({ name: text(k?.name), href: href(k) })).filter((k) => k.name && k.href)
		out.push({ name, href: link, children })
	}
	return out
}
