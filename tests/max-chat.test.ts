import { describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { loadMax, maxChatSettings, MAX_WIDGET_SRC } from '$lib/components/common/max-chat'

// Max, the store's chat helper (GoCommerce D419).

describe('Max chat', () => {
	const add = vi.fn(async () => {})

	it('is told only what the store set, and gets the storefront’s own bag', () => {
		expect(maxChatSettings(undefined, add)).toBeNull()
		expect(maxChatSettings({ active: false, welcome: 'Hi' }, add)).toBeNull()
		expect(maxChatSettings({ active: true, welcome: 'Namaste', whatsapp: '+91 98765 43210' }, add)).toEqual({
			platform: 'shopnx',
			welcome: 'Namaste',
			whatsapp: '+91 98765 43210',
			addToBag: add
		})
	})

	it("is pointed at the engine pass-through, since this origin's own /api/* answers with pages", () => {
		expect(maxChatSettings({ active: true }, add, '/backend')?.base).toBe('/backend')
		expect(maxChatSettings({ active: true }, add)).not.toHaveProperty('base')
	})

	it("passes the store's chat ID only when its settings carry one", () => {
		expect(maxChatSettings({ active: true, bot: 'mx_abc123' }, add)?.bot).toBe('mx_abc123')
		expect(maxChatSettings({ active: true }, add)).not.toHaveProperty('bot')
		expect(maxChatSettings({ active: true, bot: '' }, add)).not.toHaveProperty('bot')
	})

	it('loads its script once, with its settings in place first', () => {
		const settings = maxChatSettings({ active: true }, add)!
		expect(loadMax(settings)).toBe(true)
		const s = document.getElementById('max-chat-widget') as HTMLScriptElement
		expect(s.src).toBe(MAX_WIDGET_SRC)
		expect((window as any).MaxChat).toBe(settings)
		expect(loadMax(settings)).toBe(false)
		expect(document.querySelectorAll('#max-chat-widget')).toHaveLength(1)
	})

	it('stays off checkout, payment and order pages, like BotPenguin', () => {
		const css = readFileSync('src/app.css', 'utf8')
		expect(css).toMatch(/html\.no-shop-chat \.max-root\s*\{\s*display: none !important;/)
		const loader = readFileSync('src/lib/components/common/max-chat.svelte', 'utf8')
		expect(loader).toContain('chatAllowedOn(page.url.pathname)')
	})
})
