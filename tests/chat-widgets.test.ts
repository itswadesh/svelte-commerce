import { describe, expect, it, beforeEach } from 'vitest'
import { enabledChats, loadChat } from '../src/lib/components/common/chat-widgets'

// Intercom, Zoho SalesIQ and Zendesk (GoCommerce D461).

const ZOHO = 'siq0123456789abcdef0123456789abcdef'
const ZENDESK = '1a2b3c4d-0000-4111-8222-123456789abc'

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
