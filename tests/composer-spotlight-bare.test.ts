import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { render } from '@testing-library/svelte'
import Spotlight from '$lib/composer/sections/Spotlight.svelte'

const css = readFileSync('src/lib/composer/sections/Spotlight.svelte', 'utf8').split('<style>')[1]
const rule = (selector: string) => css.match(new RegExp(`${selector.replace(/[.]/g, '\\.')}\\s*\\{([^}]*)\\}`))?.[1] ?? ''

// A hero with no picture draws its words straight on the page. They were drawn in the page's own
// background colour, so the heading, the text and the second button vanished (the cursor still
// found the links). The words must take the theme's text colour there, never its background.
describe('a spotlight banner without a picture', () => {
	it('marks itself bare so the words can use the text colour', () => {
		const { container } = render(Spotlight, { section: { id: 'hero', type: 'spotlight', settings: { heading: 'Makeup Removal', secondary_button_text: 'Our Story', secondary_button_link: '/pages/about-us' } } as any })
		expect(container.querySelector('section')!.className).toContain('cmp-spot--bare')
		expect(container.textContent).toContain('Our Story')
	})

	it('inks the words with the text colour, on the page background', () => {
		const bare = rule('.cmp-spot--bare')
		expect(bare).toContain('--spot-ink: var(--foreground)')
		expect(bare).not.toContain('--spot-ink: var(--background)')
		expect(bare).toContain('--spot-ground: var(--background)')
	})

	it('never paints the frame in the ink colour', () => {
		const frame = rule('.cmp-spot__frame')
		expect(frame).toContain('background: hsl(var(--spot-ground, var(--foreground)))')
		expect(frame).not.toMatch(/background:\s*hsl\(var\(--spot-ink\)\)/)
	})
})
