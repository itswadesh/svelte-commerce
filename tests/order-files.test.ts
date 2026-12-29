import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte'
import type { OrderFileAsks } from '$lib/order-files.svelte'

// Files with the order (GoCommerce D444): a bag line's file, sent when chosen and kept with the line.
const asks: OrderFileAsks = {
	order: { label: 'Upload your ID', required: true },
	products: [{ productId: 'p1', label: 'Upload prescription', required: true, accept: 'images_pdf' }],
	maxBytes: 10 << 20
}
const sent: any[] = []
const orderFileService = {
	asks: async () => asks,
	list: async () => [],
	upload: async ({ lineId, file }: { lineId: string | null; file: File }) => {
		sent.push({ lineId, name: file.name })
		return { id: '9', lineId, orderLineId: null, label: 'Upload prescription', filename: file.name, contentType: file.type, size: file.size }
	},
	remove: async () => {}
}
const cartState: { cart: any } = { cart: {} }
vi.mock('kitcommerce.config', () => ({ services: { orderFileService } }))
vi.mock('$lib/core/stores/index.js', () => ({ getCartState: () => cartState }))
vi.mock('svelte-sonner', () => ({ toast: { error: vi.fn() } }))
vi.mock('$lib/motion', () => ({ fade: () => ({ duration: 0 }), slide: () => ({ duration: 0 }) }))

const { default: LineOrderFile } = await import('$lib/components/order-files/line-order-file.svelte')
const files = await import('$lib/order-files.svelte')

beforeEach(() => {
	sent.length = 0
	cartState.cart = { id: 'cart_1', lineItems: [{ id: 'l1', productId: 'p1', title: 'Cough syrup' }] }
	files.bagFiles.key = ''
	files.bagFiles.files = []
})

describe('a file with the order', () => {
	it('asks under the line of a product that wants one, and sends the file chosen with that line', async () => {
		render(LineOrderFile, { line: cartState.cart.lineItems[0] })
		await screen.findByText('Upload prescription')
		expect(files.missing(cartState.cart)).toEqual(['Upload your ID', 'Upload prescription for Cough syrup'])

		const input = document.querySelector('input[type=file]') as HTMLInputElement
		const pdf = new File(['%PDF-1.4'], 'rx.pdf', { type: 'application/pdf' })
		Object.defineProperty(input, 'files', { value: [pdf] })
		await fireEvent.change(input)
		await waitFor(() => expect(sent).toEqual([{ lineId: 'l1', name: 'rx.pdf' }]))
		await screen.findByText('rx.pdf')
		expect(files.missing(cartState.cart)).toEqual(['Upload your ID'])
	})

	it('refuses in the browser what the store would refuse', () => {
		const big = new File([new Uint8Array(11 << 20)], 'scan.pdf', { type: 'application/pdf' })
		expect(files.precheck(big)).toContain('up to 10 MB')
		expect(files.precheck(new File(['x'], 'notes.txt', { type: 'text/plain' }))).toBe('Please choose a photo or a PDF.')
		expect(files.precheck(new File(['x'], 'photo.jpg', { type: 'image/jpeg' }), 'pdf')).toBe('Please choose a PDF.')
		expect(files.inputAccept('images')).toBe('image/*')
	})

	it('reads the bag’s files only from a store that asks for one', async () => {
		const list = vi.spyOn(orderFileService, 'list')
		const ask = vi.spyOn(orderFileService, 'asks').mockResolvedValueOnce({ order: null, products: [], maxBytes: 10 << 20 })
		await files.refreshBag(cartState.cart, true)
		expect(list).not.toHaveBeenCalled()
		await files.refreshBag(cartState.cart, true)
		expect(list).toHaveBeenCalledWith({ cartId: 'cart_1' })
		list.mockRestore()
		ask.mockRestore()
	})
})
