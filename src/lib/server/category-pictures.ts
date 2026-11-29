/**
 * Every category's own picture, by slug, at any depth, as `resolve` turns the engine's path into an
 * address. The core categories loader keeps a top category's picture but builds each sub-category
 * from its name and slug alone, so a store's uploaded sub-category pictures never reached the Shop
 * by Category page: it showed a borrowed product photo, or a letter. One engine call for the whole
 * tree. Empty on any failure, and the cards fall back as before.
 */
export async function ownCategoryPictures(
	engine: string,
	store: string,
	resolve: (url: unknown) => string | undefined,
	fetchFn: typeof fetch
): Promise<Map<string, string>> {
	const out = new Map<string, string>()
	try {
		const res = await fetchFn(`${engine.replace(/\/+$/, '')}/api/categories?limit=500`, {
			headers: { accept: 'application/json', 'x-store': store },
			signal: AbortSignal.timeout(2500)
		})
		if (!res.ok) return out
		type Node = { slug?: string; metadata?: { image?: unknown } | null; children?: Node[] | null }
		const walk = (nodes: Node[] | null | undefined) => {
			for (const n of nodes ?? []) {
				const img = resolve(n?.metadata?.image)
				if (n?.slug && img) out.set(n.slug, img)
				walk(n?.children)
			}
		}
		walk((await res.json())?.data)
	} catch {
		// Leave the map empty.
	}
	return out
}
