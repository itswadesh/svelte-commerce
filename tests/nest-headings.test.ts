import { describe, expect, it } from 'vitest'
import { nestHeadings } from '$lib/utils/nest-headings'

describe('nestHeadings', () => {
	it('lifts a description that starts at h5 to h3, keeping its steps', () => {
		expect(nestHeadings('<h5>Care</h5><h6 class="x">Wash</h6>')).toBe('<h3>Care</h3><h4 class="x">Wash</h4>')
	})
	it('lowers h1 and h2 under the section heading', () => {
		expect(nestHeadings('<H1>A</H1><h2>B</h2>')).toBe('<h3>A</h3><h4>B</h4>')
	})
	it('leaves html without headings, or already at h3, alone', () => {
		expect(nestHeadings('<p>hi</p><hr>')).toBe('<p>hi</p><hr>')
		expect(nestHeadings('<h3>A</h3>')).toBe('<h3>A</h3>')
	})
})
