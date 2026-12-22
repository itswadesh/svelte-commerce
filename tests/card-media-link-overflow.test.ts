import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

// The default product card's picture link is a row of the card's subgrid. On a collection page the
// card sits in an <li>, so the subgrid has no parent grid, and Chrome sizes a row to 0 when the
// item in it is a scroll container: `overflow: hidden` (or auto/scroll) on the link made every
// picture on InstyleGlam's collection pages vanish while titles and prices showed. A theme that
// wants rounded, clipped pictures uses `overflow: clip`, which clips without the scroll container.
function cssFiles(dir: string): string[] {
	return readdirSync(dir).flatMap((name) => {
		const p = join(dir, name)
		if (statSync(p).isDirectory()) return cssFiles(p)
		return p.endsWith('.css') ? [p] : []
	})
}

function scrollingLinkRules(css: string): string[] {
	const found: string[] = []
	for (const m of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
		const selectors = m[1].split(',').map((s) => s.trim())
		// The link itself, not something inside it (`.dpc__media-link .dpc__frame`).
		const onLink = selectors.some((s) => /\.dpc__media-link(:[\w-]+(\([^)]*\))?)*$/.test(s))
		if (onLink && /overflow(-[xy])?\s*:\s*(hidden|auto|scroll)/.test(m[2])) found.push(m[1].trim())
	}
	return found
}

describe('product card picture link is never a scroll container', () => {
	const files = [...cssFiles('src/themes'), ...cssFiles('src/lib/theme'), 'src/app.css']
	it.each(files)('%s', (file) => {
		expect(scrollingLinkRules(readFileSync(file, 'utf8'))).toEqual([])
	})

	it('the checker catches the rule that blanked the pictures', () => {
		expect(scrollingLinkRules("[data-layout='runway'] .dpc__media-link {\n\toverflow: hidden;\n}")).toHaveLength(1)
		expect(scrollingLinkRules("[data-layout='runway'] .dpc__media-link {\n\toverflow: clip;\n}")).toEqual([])
		expect(scrollingLinkRules('.dpc__media-link .dpc__frame { overflow: hidden }')).toEqual([])
	})

	it('the card component itself keeps the link unclipped', () => {
		const card = readFileSync('src/lib/theme/default/DefaultProductCard.svelte', 'utf8')
		const style = card.slice(card.indexOf('<style>'))
		expect(scrollingLinkRules(style)).toEqual([])
	})
})
