/**
 * Renumbers the headings in merchant HTML so its top level is `top` and the rest keep their
 * steps below it (h5/h6 become h3/h4 under an h2 section). Descriptions are pasted from
 * anywhere, and an h5 straight after the page's h2 is a skipped level to a screen reader.
 */
export function nestHeadings(html: string, top = 3): string {
	const levels = [...html.matchAll(/<h([1-6])\b/gi)].map((m) => Number(m[1]))
	if (!levels.length) return html
	const shift = top - Math.min(...levels)
	if (!shift) return html
	return html.replace(/<(\/?)h([1-6])\b/gi, (_, slash, level) => `<${slash}h${Math.min(6, Number(level) + shift)}`)
}
