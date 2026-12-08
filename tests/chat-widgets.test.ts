import { describe, expect, it, beforeEach } from 'vitest'
import { JIVO_SRC, loadFreshchat, loadJivo, pickChatWidget, validFreshchat, validJivoId } from '../src/lib/components/common/chat-widgets'

// Freshchat and JivoChat (GoCommerce D458).

const token = '99198db8-ea46-4f69-a106-4fd0076835b4'
const bot = '6ffd62fkb3013e15bc12ba60'

describe('which chat shows', () => {
	it('shows one third-party chat: BotPenguin, else Freshchat, else JivoChat', () => {
		const all = {
			botpenguin: { active: true, botId: bot },
			freshchat: { active: true, token },
			jivochat: { active: true, widgetId: 'aBcD3fGh1J' },
		}
		expect(pickChatWidget(all)).toEqual({ kind: 'botpenguin', botId: bot })
		expect(pickChatWidget({ ...all, botpenguin: { active: false } })).toEqual({ kind: 'freshchat', token, host: 'https://wchat.freshchat.com' })
		expect(pickChatWidget({ jivochat: all.jivochat, freshchat: { active: true, token: 'bad' } })).toEqual({ kind: 'jivochat', widgetId: 'aBcD3fGh1J' })
		expect(pickChatWidget({ jivochat: { active: false, widgetId: 'aBcD3fGh1J' } })).toBeNull()
		expect(pickChatWidget(undefined)).toBeNull()
	})
})

describe('the IDs', () => {
	it('keeps only a UUID token and an https freshchat.com host', () => {
		expect(validFreshchat(` ${token} `, 'Acme-1.in.freshchat.com/')).toEqual({ token, host: 'https://acme-1.in.freshchat.com' })
		for (const [t, h] of [
			[`${token}";alert(1)//`, ''],
			[token, 'https://evil.example'],
			[token, 'https://wchat.freshchat.com.evil.example'],
			[token, 'http://wchat.freshchat.com'],
		])
			expect(validFreshchat(t, h)).toBeNull()
	})

	it('keeps only letters and numbers for JivoChat', () => {
		expect(validJivoId(' aBcD3fGh1J ')).toBe('aBcD3fGh1J')
		for (const bad of ['aBcD3fGh1J/../x', '<script>', '', null]) expect(validJivoId(bad)).toBeNull()
	})
})

describe('the scripts', () => {
	beforeEach(() => {
		document.getElementById('Freshchat-js-sdk')?.remove()
		document.getElementById('jivo-widget-js')?.remove()
	})

	it('loads Freshchat’s widget.js from its host once, and starts it with the token', () => {
		expect(loadFreshchat(token, undefined)).toBe(true)
		const s = document.getElementById('Freshchat-js-sdk') as HTMLScriptElement
		expect(s.src).toBe('https://wchat.freshchat.com/js/widget.js')
		const calls: unknown[] = []
		;(window as unknown as { fcWidget: unknown }).fcWidget = { init: (o: unknown) => calls.push(o) }
		s.onload?.(new Event('load'))
		expect(calls).toEqual([{ token, host: 'https://wchat.freshchat.com' }])
		expect(loadFreshchat(token, undefined)).toBe(false)
		expect(loadFreshchat('<script>', undefined)).toBe(false)
	})

	it('loads JivoChat’s own address with the widget ID, once', () => {
		expect(loadJivo('aBcD3fGh1J')).toBe(true)
		expect((document.getElementById('jivo-widget-js') as HTMLScriptElement).src).toBe(JIVO_SRC + 'aBcD3fGh1J')
		expect(loadJivo('aBcD3fGh1J')).toBe(false)
		expect(document.querySelectorAll('#jivo-widget-js')).toHaveLength(1)
	})
})
