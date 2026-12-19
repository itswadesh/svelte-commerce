/**
 * The storefront address of a product page, from its slug.
 *
 * The slug goes in as one path segment, percent-encoded. A store may type or import any slug it
 * likes (GoCommerce keeps punctuation and only folds whitespace, `cleanProductSlug`), so a slug can
 * hold `%`, `#`, `?`, `/` or `&`. Pasted raw into `/products/${slug}`, those links broke for those
 * products only: `#` and `?` cut the slug short, `/` reaches no route, and a stray `%` is a
 * malformed URL. The rest of the catalogue opened fine, which is how it reached support ("some
 * products do not open from search", All In One Store, 19 Dec 2026). SvelteKit decodes the segment
 * back into `params.slug`, and the connector encodes it again for the API, so every slug the API
 * accepts lands on its own page.
 */
export function productHref(slug: unknown, query = ''): string {
	const value = typeof slug === 'string' ? slug : slug === null || slug === undefined ? '' : String(slug)
	return `/products/${encodeURIComponent(value)}${query}`
}
