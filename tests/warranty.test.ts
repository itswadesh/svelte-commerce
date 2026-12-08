import { describe, expect, it, vi } from 'vitest'

vi.mock('kitcommerce.config', () => ({ services: {} }))

import { engineMessage, registrationBody, warrantyFrom } from '../src/lib/server/warranty'

describe('warranty registration (GoCommerce D462)', () => {
	it('is off unless the engine lists the plugin, and reads whether serial numbers are taken', () => {
		expect(warrantyFrom(null)).toBeNull()
		expect(warrantyFrom([{ key: 'affiliates' }])).toBeNull()
		expect(warrantyFrom([{ key: 'warranty' }])).toEqual({ allowSerial: false })
		expect(warrantyFrom([{ key: 'warranty', settings: { allow_serial: true } }])).toEqual({ allowSerial: true })
	})

	it('passes on only the known fields, trimmed, and the invoice', () => {
		const form = new FormData()
		form.set('order_number', ' 1001 ')
		form.set('product_id', '7')
		form.set('name', 'Asha')
		form.set('status', 'approved')
		form.set('serial_number', '   ')
		form.set('file', new File([new Uint8Array([37, 80, 68, 70])], 'bill.pdf', { type: 'application/pdf' }))
		const out = registrationBody(form)
		expect(out.get('order_number')).toBe('1001')
		expect(out.get('status')).toBeNull()
		expect(out.get('serial_number')).toBeNull()
		expect((out.get('file') as File).name).toBe('bill.pdf')
	})

	it("shows the engine's sentence, and a plain one otherwise", async () => {
		const res = new Response(JSON.stringify({ error: { message: 'that product is not on order 1001' } }), { status: 400 })
		expect(await engineMessage(res)).toBe('That product is not on order 1001.')
		expect(await engineMessage(new Response('', { status: 429 }))).toMatch(/Too many/)
		expect(await engineMessage(null)).toMatch(/could not be reached/)
	})
})
