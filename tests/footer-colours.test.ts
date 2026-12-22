import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { render } from '@testing-library/svelte'
import { tick } from 'svelte'
import { themeTokenDeclarations, hexToTriplet } from '$lib/composer/theme-tokens'
import { themeOptions } from '$lib/composer/theme-options'

// A store's own footer and WhatsApp corner (a merchant's ask, 22 Dec 2026): four colours and a side,
// each absent unless the store set it, so every other store keeps the footer it has today.

const page = vi.hoisted(() => ({
	data: { store: { plugins: { whatsappChatButton: { active: true, phone: '919000000000' } } }, themeSettings: {} as Record<string, unknown> },
	url: new URL('http://shop.test/')
}))
vi.mock('$app/state', () => ({ page }))

import WhatsAppChatButton from '../src/lib/core/components/plugins/whatsapp-chat-button.svelte'

describe('footer colours', () => {
	it('emits nothing for a store that set none', () => {
		const out = themeTokenDeclarations({ background: '#fafafa', text: '#111111' })
		expect(Object.keys(out).filter((k) => k.startsWith('--footer'))).toEqual([])
	})

	it('emits each colour the store set, and a light colour scheme on a light footer', () => {
		const out = themeTokenDeclarations({ footer_background: '#FFFFFF', footer_text: '#303047', footer_button: '#3fc1ca', footer_button_text: '#ffffff' })
		expect(out['--footer-bg']).toBe(hexToTriplet('#ffffff'))
		expect(out['--footer-fg']).toBe(hexToTriplet('#303047'))
		expect(out['--footer-soft']).toBe('#303047')
		expect(out['--footer-btn']).toBe(hexToTriplet('#3fc1ca'))
		expect(out['--footer-btn-fg']).toBe(hexToTriplet('#ffffff'))
		expect(out['--footer-scheme']).toBe('light')
		expect(themeTokenDeclarations({ footer_background: '#101010' })['--footer-scheme']).toBe('dark')
	})

	it('drops anything that is not #rrggbb', () => {
		const out = themeTokenDeclarations({ footer_background: 'red', footer_button: '#3fc1ca;color:red' })
		expect(Object.keys(out).filter((k) => k.startsWith('--footer'))).toEqual([])
	})

	it('the default footer reads every colour through a fallback to the one it drew before', () => {
		const css = readFileSync('src/lib/theme/default/street.css', 'utf8')
		const start = css.indexOf('/* ---------- Footer: the dark block')
		const block = css.slice(start, css.indexOf('/* ---------- Bag and empty states', start))
		expect(block).toContain('--st-foot-bg: var(--footer-bg, var(--foreground));')
		expect(block).toContain('--st-foot-fg: var(--footer-fg, var(--background));')
		expect(block).toContain('background: hsl(var(--footer-btn, var(--background)));')
		expect(block).toContain('color: hsl(var(--footer-btn-fg, var(--foreground)));')
		expect(block).toContain('color-scheme: var(--footer-scheme, dark);')
		// Only the logo's light panel still names the theme's background directly.
		const direct = block.split('\n').filter((l) => /hsl\(var\(--(background|foreground)\)/.test(l))
		expect(direct).toEqual(['\tbackground: hsl(var(--background));'])
	})
})

describe('WhatsApp button side', () => {
	it('is left unless the store chose right', () => {
		expect(themeOptions({}).chat_button_side).toBe('left')
		expect(themeOptions({ chat_button_side: 'top' }).chat_button_side).toBe('left')
		expect(themeOptions({ chat_button_side: 'right' }).chat_button_side).toBe('right')
	})

	it('floats in the corner the store chose', async () => {
		page.data.themeSettings = {}
		const left = render(WhatsAppChatButton)
		await tick()
		const l = left.container.querySelector('button')!
		expect(l.classList.contains('left-4')).toBe(true)
		expect(l.classList.contains('right-4')).toBe(false)
		left.unmount()

		page.data.themeSettings = { chat_button_side: 'right' }
		const right = render(WhatsAppChatButton)
		await tick()
		const r = right.container.querySelector('button')!
		expect(r.classList.contains('right-4')).toBe(true)
		expect(r.classList.contains('left-4')).toBe(false)
	})
})
