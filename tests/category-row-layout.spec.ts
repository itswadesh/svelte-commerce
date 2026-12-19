import { test, expect } from '@playwright/test'
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { compile } from 'svelte/compiler'
import { render } from 'svelte/server'
import postcss from 'postcss'
import tailwindcss from 'tailwindcss'

// The home page's category row on phones (category-row.svelte). A name longer than its 72 px tile
// ran out of it on one line and over the next tile's name (owner, 19 Dec 2026, a GenZ tees store:
// "Corporate" under "Avenger Corporate Edition"). The label was a centred flex item sized to its
// text, and Chrome sizes a line-clamped box at its full one-line width, so it never wrapped.
//
// Needs no app or backend: the real component is rendered on the server with long names and
// styled by Tailwind, then measured in Chrome. `npx playwright test category-row-layout`.

const NAMES = [
	'Corporate',
	'Avenger Corporate Edition',
	'Supercalifragilisticexpialidocious',
	'Office Humour and Meeting Survival Kits for Mondays',
	'Tees'
]

async function pageHtml() {
	const src = readFileSync('src/lib/components/home/category-row.svelte', 'utf8')
	const { js } = compile(src, { generate: 'server', css: 'injected', filename: 'category-row.svelte' })
	const dir = mkdtempSync(join(tmpdir(), 'cat-row-'))
	const file = join(dir, 'category-row.js')
	writeFileSync(file, js.code)
	const Row = (await import(pathToFileURL(file).href)).default
	const categories = NAMES.map((name, i) => ({ slug: `c${i}`, name, thumbnail: i % 2 ? undefined : `data:image/gif;base64,R0lGODlhAQABAAAAACw=` }))
	const { head, body } = render(Row, { props: { categories } })
	const css = await postcss([tailwindcss({ content: [{ raw: body, extension: 'html' }] })]).process(
		'@tailwind base; @tailwind components; @tailwind utilities;',
		{ from: undefined }
	)
	return `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css.css}</style>${head}</head><body>${body}</body></html>`
}

for (const width of [360, 390]) {
	test(`category names at ${width}px stay inside their own tile and never overlap`, async ({ page }) => {
		await page.setViewportSize({ width, height: 800 })
		await page.setContent(await pageHtml())

		const boxes = await page.$$eval('[data-testid="category-row"] li', (lis) =>
			lis.map((li) => {
				const label = li.querySelector('a > span:last-child') as HTMLElement
				const tile = li.getBoundingClientRect()
				const text = label.getBoundingClientRect()
				return {
					name: label.textContent?.trim(),
					tile: { left: tile.left, right: tile.right },
					text: { left: text.left, right: text.right, top: text.top, bottom: text.bottom },
					// Anything wider than the label's box is clipped (overflow hidden) or spills out.
					spills: label.scrollWidth > label.clientWidth + 1,
					cut: label.scrollHeight > label.clientHeight + 1,
					lines: Math.round(text.height / parseFloat(getComputedStyle(label).lineHeight))
				}
			})
		)
		expect(boxes.map((b) => b.name)).toEqual(NAMES)
		for (const b of boxes) {
			expect(b.text.left, `${b.name} starts inside its tile`).toBeGreaterThanOrEqual(b.tile.left - 0.5)
			expect(b.text.right, `${b.name} ends inside its tile`).toBeLessThanOrEqual(b.tile.right + 0.5)
			expect(b.spills, `${b.name} fits across`).toBe(false)
			expect(b.lines, `${b.name} takes at most three lines`).toBeLessThanOrEqual(3)
		}
		for (let i = 1; i < boxes.length; i++) {
			expect(boxes[i].text.left, `${boxes[i].name} clears ${boxes[i - 1].name}`).toBeGreaterThanOrEqual(boxes[i - 1].text.right)
		}
		// A three-word name wraps and shows in full, nothing cut off.
		expect(boxes[1].lines).toBeGreaterThan(1)
		expect(boxes[1].cut, `${boxes[1].name} shows in full`).toBe(false)
	})
}

test('the row is for phones only: hidden at 1440px', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 })
	await page.setContent(await pageHtml())
	await expect(page.getByTestId('category-row')).toBeHidden()
})
