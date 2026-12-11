// The category the side list opens on: the one the link names (?c=), if the store still has it,
// else the first, so an old shared link never lands on an empty page.
export function pickCategory<T extends { slug: string }>(categories: T[], wanted: string | null): T | undefined {
	return categories.find((c) => c.slug === wanted) ?? categories[0]
}
