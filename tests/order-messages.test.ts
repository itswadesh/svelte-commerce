import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/svelte'

const svc = vi.hoisted(() => ({ listMessages: vi.fn(), postMessage: vi.fn() }))
vi.mock('$lib/core/services/index.js', () => ({ orderService: svc }))
// jsdom has no Web Animations.
vi.mock('$lib/motion', () => ({ fade: () => ({ duration: 0 }), slide: () => ({ duration: 0 }) }))

const { default: OrderMessages } = await import('$lib/components/order/order-messages.svelte')

const msg = (over = {}) => ({
	id: '1',
	sellerId: null,
	author: 'store',
	body: 'It ships tomorrow.',
	files: [{ id: 'k1', filename: 'label.pdf', contentType: 'application/pdf', size: 2048, url: 'http://engine.test/api/orders/GC-1/messages/files/k1?token=t' }],
	createdAt: '2026-12-01T10:00:00Z',
	...over
})
const threads = () => [
	{ sellerId: null, name: 'Tara Jewels', messages: [msg()] },
	{ sellerId: '4', name: 'Silver House', messages: [] }
]
const refused = (status: number, message = '') => Object.assign(new Error(message), { status })

beforeEach(() => {
	svc.listMessages.mockReset()
	svc.postMessage.mockReset()
})

describe('order messages', () => {
	it('render nothing while the store has messages off', async () => {
		svc.listMessages.mockResolvedValue(null)
		const { container } = render(OrderMessages, { orderNo: 'GC-1' })
		await vi.waitFor(() => expect(svc.listMessages).toHaveBeenCalledWith({ orderNo: 'GC-1' }))
		expect(container.querySelector('[data-testid="order-messages"]')).toBeNull()
	})

	it("show the store's thread with its attachment through the token link, and switch to a seller's", async () => {
		svc.listMessages.mockResolvedValue(threads())
		render(OrderMessages, { orderNo: 'GC-1' })
		expect(await screen.findByText('It ships tomorrow.')).toBeInTheDocument()
		const file = screen.getByRole('link', { name: /label\.pdf/ })
		expect(file).toHaveAttribute('href', 'http://engine.test/api/orders/GC-1/messages/files/k1?token=t')
		expect(file).toHaveAttribute('target', '_blank')

		await fireEvent.click(screen.getByRole('button', { name: 'Silver House' }))
		expect(screen.getByRole('button', { name: 'Silver House' })).toHaveAttribute('aria-pressed', 'true')
		expect(screen.getByText('Write to Silver House about this order. Their answer appears here.')).toBeInTheDocument()
		expect(screen.getByLabelText('Your message to Silver House')).toBeInTheDocument()
	})

	it("send to the chosen seller's thread, with a sending state, and add the message", async () => {
		svc.listMessages.mockResolvedValue(threads())
		let finish!: (v: unknown) => void
		svc.postMessage.mockReturnValue(new Promise((r) => (finish = r)))
		render(OrderMessages, { orderNo: 'GC-1' })
		await fireEvent.click(await screen.findByRole('button', { name: 'Silver House' }))
		await fireEvent.input(screen.getByLabelText('Your message to Silver House'), { target: { value: 'Is the chain 18 inches?' } })
		await fireEvent.click(screen.getByRole('button', { name: /Send/ }))
		expect(await screen.findByText('Sending…')).toBeInTheDocument()
		expect(svc.postMessage).toHaveBeenCalledWith({ orderNo: 'GC-1', body: 'Is the chain 18 inches?', sellerId: '4', files: [] })
		finish(msg({ id: '9', sellerId: '4', author: 'shopper', body: 'Is the chain 18 inches?', files: [] }))
		expect(await screen.findByText('Message sent.')).toBeInTheDocument()
		expect(screen.getByText('Is the chain 18 inches?')).toBeInTheDocument()
		expect(screen.getByLabelText('Your message to Silver House')).toHaveValue('')
	})

	it('refuse an empty message, a fourth file, a large file and a wrong kind before sending', async () => {
		svc.listMessages.mockResolvedValue(threads())
		render(OrderMessages, { orderNo: 'GC-1' })
		await fireEvent.click(await screen.findByRole('button', { name: /Send/ }))
		expect(screen.getByRole('alert')).toHaveTextContent('Write a message or attach a file.')
		expect(svc.postMessage).not.toHaveBeenCalled()

		const input = screen.getByTestId('order-message-files') as HTMLInputElement
		const pick = (files: File[]) => fireEvent.change(input, { target: { files } })
		await pick([new File(['x'], 'notes.txt', { type: 'text/plain' })])
		expect(screen.getByRole('alert')).toHaveTextContent('Only photos (JPEG, PNG or WebP) and PDFs can be attached.')
		const big = new File(['x'], 'huge.jpg', { type: 'image/jpeg' })
		Object.defineProperty(big, 'size', { value: 6 * 1024 * 1024 })
		await pick([big])
		expect(screen.getByRole('alert')).toHaveTextContent('huge.jpg is larger than 5 MB.')
		await pick(['a', 'b', 'c', 'd'].map((n) => new File(['x'], `${n}.png`, { type: 'image/png' })))
		expect(screen.getByRole('alert')).toHaveTextContent('You can attach up to 3 files.')
		expect(screen.getAllByRole('button', { name: /^Remove / })).toHaveLength(3)
		await fireEvent.click(screen.getByRole('button', { name: 'Remove a.png' }))
		expect(screen.getAllByRole('button', { name: /^Remove / })).toHaveLength(2)
	})

	it.each([
		[409, 'This store is not taking messages on orders at the moment.'],
		[413, 'A file is too large. Each file can be at most 5 MB.'],
		[415, 'Only photos (JPEG, PNG or WebP) and PDFs can be attached.'],
		[429, 'You have sent several messages in a short time. Please wait a few minutes and try again.']
	])('word a %i refusal plainly', async (status, words) => {
		svc.listMessages.mockResolvedValue(threads())
		svc.postMessage.mockRejectedValue(refused(status, 'engine words'))
		render(OrderMessages, { orderNo: 'GC-1' })
		await fireEvent.input(await screen.findByLabelText('Your message to Tara Jewels'), { target: { value: 'Hello' } })
		await fireEvent.click(screen.getByRole('button', { name: /Send/ }))
		expect(await screen.findByRole('alert')).toHaveTextContent(words)
		expect(screen.getByLabelText('Your message to Tara Jewels')).toHaveValue('Hello')
	})
})
