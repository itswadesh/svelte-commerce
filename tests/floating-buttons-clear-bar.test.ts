import { describe, it, expect, vi } from 'vitest'
import { render } from '@testing-library/svelte'
import { tick } from 'svelte'

// On a phone the product page's Add to bag bar is always there (2026-12-09) and publishes its height
// as --pdp-bar-space; a floating button that ignored it would sit under the bar.

vi.mock('$app/state', () => ({
	page: { data: { store: { plugins: { whatsappChatButton: { active: true, phone: '+91 90000 00000' } } } }, url: new URL('http://shop.test/') }
}))

import WhatsAppChatButton from '../src/lib/core/components/plugins/whatsapp-chat-button.svelte'

describe('floating buttons and the product page bar', () => {
	it('the WhatsApp button sits above the bar while it shows', async () => {
		const { container } = render(WhatsAppChatButton)
		await tick()
		const button = container.querySelector('button')!
		expect(button).toBeTruthy()
		expect(button.className).toContain('var(--pdp-bar-space,0px)')
		expect(button.className).toContain('var(--bottom-bar-space,0px)')
	})
})
