import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte'
import LineDesign from '$lib/customizer/line-design.svelte'
import { designPictures, orderLineDesign, rememberDesign, rememberedDesign, type LineDesignView } from '$lib/customizer/line-design'

vi.mock('$app/state', () => ({ page: { data: { store: { currency: { code: 'INR' } } }, url: new URL('http://shop.test/') } }))

// An order line as connector 0.133.0 maps it (lineDesignOf).
const twoSided = {
	title: 'Cotton tee',
	qty: 1,
	designId: 'd1',
	designPreview: '/media/front.png',
	designKind: 'print',
	designSides: [
		{ key: 'front', label: 'Front', previewUrl: '/media/front.png', printUrl: '/media/front-print.png', dpi: 150, widthMm: 300, heightMm: 400 },
		{ key: 'back', label: 'Back', previewUrl: '/media/back.png', printUrl: '/media/back-print.png', dpi: 150, widthMm: 300, heightMm: 400 }
	],
	engravings: [],
	designCharge: 149
}

const engraved = {
	title: 'Name pendant',
	qty: 2,
	designId: 'd2',
	designPreview: '/media/pendant.jpg',
	designKind: 'engrave',
	designSides: [],
	engravings: [{ position: 'back', label: 'Back of pendant', lines: ['Asha', '2026'], fontFamily: 'Great Vibes', ink: '#222', anchor: null, previewUrl: '/media/pendant.jpg' }],
	designCharge: 99
}

describe('a line’s design', () => {
	beforeEach(() => localStorage.clear())

	it('reads an order line’s sides and engravings, and nothing from a plain line', () => {
		expect(orderLineDesign({ title: 'Mug' })).toBeNull()
		expect(orderLineDesign(twoSided)?.sides.map((s) => s.label)).toEqual(['Front', 'Back'])
		expect(orderLineDesign(engraved)?.engravings).toEqual([
			{ key: 'back', label: 'Back of pendant', previewUrl: '/media/pendant.jpg', lines: ['Asha', '2026'], font: 'Great Vibes' }
		])
	})

	it('gives pictures a row of their own only when there is more than the line’s picture', () => {
		expect(designPictures(orderLineDesign(twoSided))).toHaveLength(2)
		expect(designPictures(orderLineDesign(engraved))).toEqual([])
		expect(designPictures(null)).toEqual([])
	})

	it('keeps the newest designs this browser saved, for 30 days', () => {
		const view: LineDesignView = { kind: 'print', sides: [{ key: 'front', label: 'Front', previewUrl: '/f.png' }], engravings: [] }
		const day = 86_400_000
		rememberDesign('old', view, 0)
		for (let i = 0; i < 31; i++) rememberDesign(`d${i}`, view, 31 * day + i)
		expect(rememberedDesign('old')).toBeNull()
		expect(rememberedDesign('d0')).toBeNull()
		expect(rememberedDesign('d30')).toEqual(view)
		localStorage.setItem('customizer-designs', 'not json')
		expect(rememberedDesign('d30')).toBeNull()
	})
})

describe('LineDesign', () => {
	beforeEach(() => localStorage.clear())

	it('renders nothing for a line with no design', () => {
		const { container } = render(LineDesign, { line: { title: 'Mug', thumbnail: '/m.png', qty: 1 }, currencyCode: 'INR' })
		expect(container.querySelector('[data-testid="line-design"]')).toBeNull()
	})

	it('shows each printed side and what personalising added', async () => {
		render(LineDesign, { line: twoSided, currencyCode: 'INR' })
		expect(screen.getByTestId('line-design-charge').textContent).toContain('149')
		expect(screen.getByAltText('Your design, Front')).toBeTruthy()
		const back = screen.getByRole('button', { name: /Your design, Back/ })
		await fireEvent.click(back)
		await waitFor(() => expect(screen.getByRole('dialog')).toBeTruthy())
		expect(screen.getByRole('dialog').querySelector('img')?.getAttribute('src')).toBe('/media/back.png')
	})

	it('shows the engraved words with their place and font, and the charge for each', () => {
		render(LineDesign, { line: engraved, currencyCode: 'INR' })
		const words = screen.getByTestId('line-design-engravings').textContent ?? ''
		expect(words).toContain('Back of pendant')
		expect(words).toContain('Great Vibes font')
		expect(words).toContain('“Asha”')
		expect(words).toContain('“2026”')
		expect(screen.getByTestId('line-design-charge').textContent).toMatch(/each$/)
		// One place engraved: its preview is the line's own picture, so no second copy.
		expect(screen.queryByRole('button')).toBeNull()
	})

	it('shows a basket line’s sides from what this browser saved', async () => {
		rememberDesign('d9', { kind: 'print', sides: twoSided.designSides, engravings: [] })
		render(LineDesign, { line: { title: 'Cotton tee', qty: 1, designId: 'd9', designPreview: '/media/front.png', designCharge: 149 }, currencyCode: 'INR' })
		await waitFor(() => expect(screen.getByTestId('line-design-sides')).toBeTruthy())
		expect(screen.getAllByRole('button')).toHaveLength(2)
	})

	it('shows a basket line saved elsewhere as before: the words and the charge', () => {
		render(LineDesign, { line: { title: 'Cotton tee', qty: 1, designId: 'gone', designPreview: '/media/front.png', designCharge: 149 }, currencyCode: 'INR' })
		expect(screen.getByTestId('line-design').textContent).toContain('Your design')
		expect(screen.queryByTestId('line-design-sides')).toBeNull()
	})
})
