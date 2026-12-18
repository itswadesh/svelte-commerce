import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Owner, 16 Dec 2026: on a phone, sliders show no arrows and no dots; swiping does the work.
// The main banner has no pause button on phones either (owner, 18 Dec 2026); it still advances
// by itself, except under prefers-reduced-motion.
const read = (p: string) => readFileSync(p, 'utf8')

describe('slider controls on phones', () => {
	it('shared carousel arrows are hidden below md', () => {
		expect(read('src/lib/components/ui/carousel/carousel-next.svelte')).toContain('max-md:hidden')
		expect(read('src/lib/components/ui/carousel/carousel-previous.svelte')).toContain('max-md:hidden')
	})

	it('banner block dots show from md up only', () => {
		expect(read('src/lib/components/page-blocks/blocks/banner-block.svelte')).toContain('class="mt-3 hidden justify-center md:flex"')
	})

	it('default homepage hides the hero dots and pause button on phones', () => {
		const s = read('src/lib/theme/default/DefaultHomepage.svelte')
		expect(s).toMatch(/@media \(max-width: 767px\) \{\s*\.ed-dot,\s*\.ed-slider__playpause \{\s*display: none;/)
		// Reduced motion still stops the autoplay, so nothing moves without a control.
		expect(s).toContain("matchMedia('(prefers-reduced-motion: reduce)').matches) autoplay = false")
	})

	it('composer slideshow hides arrows, dots and pause button on phones', () => {
		const s = read('src/lib/composer/sections/Slideshow.svelte')
		expect(s).not.toContain('.cmp-slides__btn:not(.cmp-slides__pause)')
		expect(s).toMatch(/max-width: 767px\) \{\s*\.cmp-slides__btn,\s*\.cmp-slides__dots,\s*\.cmp-slides__controls \{\s*display: none/)
	})

	it('garden theme hides arrows, numbered dots and the banner pause on phones, keeps rail toggles', () => {
		const s = read('src/lib/theme/garden-bazaar/garden.css')
		expect(s).toContain('.gb-shop .arrow')
		expect(s).toContain('.gb-shop .dots button,')
		expect(s).not.toContain('.gb-shop .dots button:not(.pause)')
		expect(s).toContain('.gb-shop .railActions button:not(.railToggle)')
	})
})
