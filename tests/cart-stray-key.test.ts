// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { shouldRefocusDrawer } from '../src/lib/components/nav/cart-stray-key'

const panel = document.createElement('section')
const inPanel = document.createElement('button')
panel.append(inPanel)
document.body.append(panel)

describe('shouldRefocusDrawer', () => {
	it('leaves a key alone when focus is inside the drawer', () => {
		expect(shouldRefocusDrawer(inPanel, panel)).toBe(false)
	})
	it('pulls focus back from the body, where a removed line leaves it', () => {
		expect(shouldRefocusDrawer(document.body, panel)).toBe(true)
	})
	it('pulls focus back from a plain button outside the drawer', () => {
		expect(shouldRefocusDrawer(document.createElement('button'), panel)).toBe(true)
	})
	it('lets the shopper type in the chat widget input', () => {
		const input = document.createElement('input')
		input.type = 'text'
		expect(shouldRefocusDrawer(input, panel)).toBe(false)
		expect(shouldRefocusDrawer(document.createElement('textarea'), panel)).toBe(false)
	})
	it('lets the shopper type in a contenteditable', () => {
		const div = document.createElement('div')
		Object.defineProperty(div, 'isContentEditable', { value: true })
		expect(shouldRefocusDrawer(div, panel)).toBe(false)
	})
})

