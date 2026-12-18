import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Owner, 16 Dec 2026: on a phone, sliders show no arrows and no dots; swiping does the work.
// Pause buttons stay wherever a slider moves by itself (WCAG 2.2.2).
const read = (p: string) => readFileSync(p, 'utf8')

describe('slider controls on phones', () => {
	it('shared carousel arrows are hidden below md', () => {
		expect(read('src/lib/components/ui/carousel/carousel-next.svelte')).toContain('max-md:hidden')
		expect(read('src/lib/components/ui/carousel/carousel-previous.svelte')).toContain('max-md:hidden')
	})

	it('banner block dots show from md up only', () => {
		expect(read('src/lib/components/page-blocks/blocks/banner-block.svelte')).toContain('class="mt-3 hidden justify-center md:flex"')
	})

	it('default homepage hides the hero dots on phones and keeps the pause button', () => {
		const s = read('src/lib/theme/default/DefaultHomepage.svelte')
		expect(s).toMatch(/@media \(max-width: 767px\) \{\s*\.ed-dot \{\s*display: none;/)
		expect(s).toContain('ed-slider__playpause')
	})

	it('composer slideshow hides arrows and dots on phones but not the pause button', () => {
		const s = read('src/lib/composer/sections/Slideshow.svelte')
		expect(s).toContain('.cmp-slides__btn:not(.cmp-slides__pause)')
		expect(s).toContain('cmp-slides__btn cmp-slides__pause')
	})

	it('garden theme hides arrows and numbered dots on phones, keeps pause toggles', () => {
		const s = read('src/lib/theme/garden-bazaar/garden.css')
		expect(s).toContain('.gb-shop .arrow')
		expect(s).toContain('.gb-shop .dots button:not(.pause)')
		expect(s).toContain('.gb-shop .railActions button:not(.railToggle)')
	})
})
