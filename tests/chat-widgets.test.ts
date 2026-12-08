import { describe, expect, it, beforeEach } from 'vitest'
import { JIVO_SRC, enabledChats, loadChat, loadFreshchat, loadJivo, pickChatWidget, validFreshchat, validJivoId } from '../src/lib/components/common/chat-widgets'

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

// Intercom, Zoho SalesIQ and Zendesk (GoCommerce D461).

const ZOHO = 'siq0123456789abcdef0123456789abcdef'
const ZENDESK = '1a2b3c4d-0000-4111-8222-123456789abc'
const TIDIO = 'abcdefghijklmnopqrstuvwxyz012345'
const TAWK = '5f1a2b3c4d5e6f7a8b9c0d1e'

describe('which chats load', () => {
	it('none for a store with each off or unset', () => {
		expect(enabledChats(undefined)).toEqual({})
		expect(enabledChats({ intercom: { active: false, id: 'abc12def' }, zendeskChat: { active: true } })).toEqual({})
	})

	it('each the store switched on with an ID shaped like its vendor’s', () => {
		expect(
			enabledChats({ intercom: { active: true, id: 'abc12def' }, zohoSalesiq: { active: true, id: ZOHO }, zendeskChat: { active: true, id: ZENDESK } })
		).toEqual({ intercom: 'abc12def', zoho: ZOHO, zendesk: ZENDESK })
	})

	it('never an ID that could carry anything else into a script address', () => {
		for (const id of ['abc12def/../x', 'abc"><script>', 'https://evil.example/widget?wc=' + ZOHO, 'https://salesiq.zohopublic.in.evil.example/widget?wc=' + ZOHO])
			expect(enabledChats({ intercom: { active: true, id }, zohoSalesiq: { active: true, id }, zendeskChat: { active: true, id } })).toEqual({})
	})
})

describe('one chat bubble across all eight, in a fixed order', () => {
	const all = {
		botpenguin: { active: true, botId: bot },
		freshchat: { active: true, token },
		jivochat: { active: true, widgetId: 'aBcD3fGh1J' },
		intercom: { active: true, id: 'abc12def' },
		zohoSalesiq: { active: true, id: ZOHO },
		zendeskChat: { active: true, id: ZENDESK },
		tidio: { active: true, publicKey: TIDIO },
		tawkTo: { active: true, propertyId: TAWK },
	}

	it('two on, one from each group: only the first shows', () => {
		expect(pickChatWidget({ jivochat: all.jivochat, zendeskChat: all.zendeskChat })).toEqual({ kind: 'jivochat', widgetId: 'aBcD3fGh1J' })
		expect(pickChatWidget({ zendeskChat: all.zendeskChat, intercom: all.intercom })).toEqual({ kind: 'intercom', id: 'abc12def' })
	})

	it('three on: still one', () => {
		expect(pickChatWidget({ freshchat: all.freshchat, intercom: all.intercom, zohoSalesiq: all.zohoSalesiq })).toEqual({
			kind: 'freshchat',
			token,
			host: 'https://wchat.freshchat.com',
		})
		expect(pickChatWidget({ intercom: all.intercom, zohoSalesiq: all.zohoSalesiq, zendeskChat: all.zendeskChat })).toEqual({ kind: 'intercom', id: 'abc12def' })
	})

	it('Tidio or tawk.to on beside an earlier chat: the earlier one shows', () => {
		expect(pickChatWidget({ tidio: all.tidio, freshchat: all.freshchat })?.kind).toBe('freshchat')
		expect(pickChatWidget({ tawkTo: all.tawkTo, zendeskChat: all.zendeskChat })?.kind).toBe('zendesk')
		expect(pickChatWidget({ tawkTo: all.tawkTo, tidio: all.tidio })).toEqual({ kind: 'tidio', id: TIDIO })
		expect(pickChatWidget({ tawkTo: all.tawkTo })).toEqual({ kind: 'tawkto', id: TAWK + '/default' })
	})

	it('Tidio and tawk.to stay off without a well-formed ID', () => {
		expect(pickChatWidget({ tidio: { active: true, publicKey: 'x"><script>' }, tawkTo: { active: true, propertyId: TAWK, widgetId: '../x' } })).toBeNull()
		expect(pickChatWidget({ tidio: { active: false, publicKey: TIDIO } })).toBeNull()
	})

	it('loads Tidio’s and tawk.to’s own addresses', () => {
		loadChat('tidio', TIDIO)
		loadChat('tawkto', TAWK + '/1abc2def')
		expect((document.getElementById('tidio-chat-code') as HTMLScriptElement).src).toBe('https://code.tidio.co/' + TIDIO + '.js')
		const tawk = document.getElementById('tawkto-embed') as HTMLScriptElement
		expect(tawk.src).toBe('https://embed.tawk.to/' + TAWK + '/1abc2def')
		expect(tawk.charset).toBe('UTF-8')
		expect(tawk.getAttribute('crossorigin')).toBe('*')
		expect((window as any).Tawk_API).toEqual({})
		expect((window as any).Tawk_LoadStart).toBeInstanceOf(Date)
	})

	it('takes the store record exactly as connector 0.93.0 writes it', () => {
		// gocommerce-connector's tidio() and tawkTo(): { active, publicKey } and { active, propertyId, widgetId }.
		expect(pickChatWidget({ tidio: { active: true, publicKey: TIDIO } })).toEqual({ kind: 'tidio', id: TIDIO })
		expect(pickChatWidget({ tawkTo: { active: true, propertyId: TAWK, widgetId: 'default' } })).toEqual({ kind: 'tawkto', id: TAWK + '/default' })
		expect(pickChatWidget({ tidio: { active: false }, tawkTo: { active: false } })).toBeNull()
	})

	it('a tawk.to widget ID as long as tawk.to allows, and no longer', () => {
		expect(pickChatWidget({ tawkTo: { active: true, propertyId: TAWK, widgetId: 'a'.repeat(50) } })?.kind).toBe('tawkto')
		expect(pickChatWidget({ tawkTo: { active: true, propertyId: TAWK, widgetId: 'a'.repeat(51) } })).toBeNull()
	})

	it('the first switched off, the next in order shows', () => {
		const order = ['botpenguin', 'freshchat', 'jivochat', 'intercom', 'zoho', 'zendesk', 'tidio', 'tawkto']
		const plugins: Record<string, { active: boolean }> = { ...all }
		for (const [i, key] of ['botpenguin', 'freshchat', 'jivochat', 'intercom', 'zohoSalesiq', 'zendeskChat', 'tidio', 'tawkTo'].entries()) {
			expect(pickChatWidget(plugins)?.kind).toBe(order[i])
			plugins[key] = { ...plugins[key], active: false }
		}
		expect(pickChatWidget(plugins)).toBeNull()
	})
})

describe('the scripts', () => {
	beforeEach(() => {
		for (const id of ['intercom-widget', 'zsiqscript', 'ze-snippet']) document.getElementById(id)?.remove()
	})

	it('are each vendor’s own, async, once', () => {
		loadChat('intercom', 'abc12def')
		loadChat('intercom', 'abc12def')
		loadChat('zoho', ZOHO)
		loadChat('zendesk', ZENDESK)
		const src = (id: string) => (document.getElementById(id) as HTMLScriptElement).src
		expect(src('intercom-widget')).toBe('https://widget.intercom.io/widget/abc12def')
		expect((window as any).intercomSettings.app_id).toBe('abc12def')
		expect(typeof (window as any).Intercom).toBe('function')
		expect(src('zsiqscript')).toBe('https://salesiq.zohopublic.com/widget?wc=' + ZOHO)
		expect(src('ze-snippet')).toBe('https://static.zdassets.com/ekr/snippet.js?key=' + ZENDESK)
		expect(document.querySelectorAll('#intercom-widget')).toHaveLength(1)
		expect((document.getElementById('ze-snippet') as HTMLScriptElement).async).toBe(true)
	})

	it('SalesIQ outside zoho.com loads from the data centre its address names', () => {
		loadChat('zoho', 'https://salesiq.zohopublic.in/widget?wc=' + ZOHO)
		expect((document.getElementById('zsiqscript') as HTMLScriptElement).src).toBe('https://salesiq.zohopublic.in/widget?wc=' + ZOHO)
	})
})
