import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte'
import { page } from '$app/state'

// GoCommerce D445: a store's robot check on its contact form. Cloudflare's script loads only while
// the check is on, and the form's token goes to the engine, which is the one that checks it.

const svc = vi.hoisted(() => ({ contactService: { submitContactUsForm: vi.fn(async () => ({ status: 'new' })) } }))
vi.mock('$lib/core/services', () => svc)
vi.mock('$lib/analytics', () => ({ trackGenerateLead: () => {} }))
vi.mock('$lib/motion', () => ({ fade: () => ({ duration: 0 }), fly: () => ({ duration: 0 }), scale: () => ({ duration: 0 }) }))

const { default: ContactForm } = await import('$lib/components/contact/contact-form.svelte')

const SCRIPT = 'script[src^="https://challenges.cloudflare.com/turnstile/"]'
const fill = async () => {
	await fireEvent.input(screen.getByLabelText('Your name'), { target: { value: 'Asha' } })
	await fireEvent.input(screen.getByLabelText('Email'), { target: { value: 'asha@example.com' } })
	await fireEvent.input(screen.getByLabelText('Message'), { target: { value: 'Hello' } })
}

afterEach(() => {
	page.data = {}
	document.querySelectorAll(SCRIPT).forEach((s) => s.remove())
	delete (window as unknown as { turnstile?: unknown }).turnstile
	svc.contactService.submitContactUsForm.mockClear()
})

describe('the robot check on the contact form', () => {
	it('loads nothing from Cloudflare while the store has it off', async () => {
		page.data = { store: { plugins: { turnstile: { active: false, siteKey: '' } } } }
		render(ContactForm)
		await fill()
		await fireEvent.click(screen.getByRole('button', { name: /send/i }))
		expect(document.querySelector(SCRIPT)).toBeNull()
		await waitFor(() => expect(svc.contactService.submitContactUsForm).toHaveBeenCalledOnce())
	})

	it('draws the widget with the site key, and sends its token', async () => {
		let rendered: Record<string, unknown> = {}
		;(window as unknown as { turnstile: unknown }).turnstile = {
			render: (_el: HTMLElement, opts: Record<string, unknown>) => ((rendered = opts), 'w1'),
			reset: () => {},
			remove: () => {}
		}
		page.data = { store: { plugins: { turnstile: { active: true, siteKey: '1x00000000000000000000AA' } } } }
		render(ContactForm)
		await waitFor(() => expect(rendered.sitekey).toBe('1x00000000000000000000AA'))
		await fill()

		await fireEvent.click(screen.getByRole('button', { name: /send/i }))
		expect(await screen.findByText(/finish the check that you are not a robot/i)).toBeInTheDocument()
		expect(svc.contactService.submitContactUsForm).not.toHaveBeenCalled()

		;(rendered.callback as (t: string) => void)('XXXX.DUMMY.TOKEN.XXXX')
		await fireEvent.click(screen.getByRole('button', { name: /send/i }))
		await waitFor(() =>
			expect(svc.contactService.submitContactUsForm).toHaveBeenCalledWith(expect.objectContaining({ turnstileToken: 'XXXX.DUMMY.TOKEN.XXXX' }))
		)
	})

	it('adds Cloudflare script once the check is on and the window has none', () => {
		page.data = { store: { plugins: { turnstile: { active: true, siteKey: '1x00000000000000000000AA' } } } }
		render(ContactForm)
		expect(document.querySelectorAll(SCRIPT)).toHaveLength(1)
	})
})
