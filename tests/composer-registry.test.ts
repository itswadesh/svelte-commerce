import { describe, expect, it } from 'vitest'
import { SECTIONS, SECTION_TYPES, loadSections } from '$lib/composer/registry'

describe('the section registry', () => {
	it('knows every type before any code is loaded, and loads only what is asked for', async () => {
		expect(SECTION_TYPES.hero).toBe(true)
		expect(Object.keys(SECTION_TYPES)).toHaveLength(23)
		expect(SECTIONS.hero).toBeUndefined()
		await loadSections(['hero', 'rich-text', 'hero', 'video-wall', 'toString', '__proto__'])
		expect(SECTIONS.hero).toBeTypeOf('function')
		expect(SECTIONS['rich-text']).toBeTypeOf('function')
		expect(SECTIONS.faq).toBeUndefined()
		expect(Object.keys(SECTIONS).sort()).toEqual(['hero', 'rich-text'])
	})
})
