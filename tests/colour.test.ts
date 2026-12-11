import { describe, expect, it } from 'vitest'
import { colourPaint, colourSwatches, filterPaint, isColourOption, productChoices, productColours, swatchPaint } from '$lib/product/colour'

describe('colourPaint', () => {
	it('knows garment names, whatever their case and spacing', () => {
		expect(colourPaint('Royal blue')).toBe('#2a52be')
		expect(colourPaint('rani-pink')).toBe('#e0218a')
		expect(colourPaint(' Bottle  Green ')).toBe('#0b4d2c')
		expect(colourPaint('Cream')).toBe('#f3ead3')
	})

	it('lightens or darkens a name it knows', () => {
		expect(colourPaint('Light blue')).toBe('color-mix(in srgb, #2f5dc8, white 45%)')
		expect(colourPaint('Dark green')).toBe('color-mix(in srgb, #2e7d32, black 35%)')
		expect(colourPaint('Light multicolour')).toBeNull()
	})

	it('takes a whole colour code and nothing else', () => {
		expect(colourPaint('#ABC')).toBe('#ABC')
		expect(colourPaint('rgb(10, 20, 30)')).toBe('rgb(10, 20, 30)')
		expect(colourPaint('rgb(1,2,3); position: fixed')).toBeNull()
		expect(colourPaint('Rose Gold Shimmer')).toBeNull()
		expect(colourPaint('')).toBeNull()
	})
})

describe('swatchPaint', () => {
	it("prefers the connector's code, if it is a real one", () => {
		expect(swatchPaint({ value: 'Ocean', colorCode: '#123456' })).toBe('#123456')
		expect(swatchPaint({ value: 'Navy', hex: 'url(x)' })).toBe('#1f2a52')
		expect(swatchPaint(null)).toBeNull()
	})
})

describe('productColours', () => {
	const colour = { name: 'Colour', type: 'text', values: [{ value: 'Royal blue' }, { value: 'Wine' }, { value: 'Ocean' }] }
	const size = { name: 'Size', type: 'text', values: [{ value: 'S' }, { value: 'M' }] }

	it("lists the colour option's values, painted where it can", () => {
		expect(productColours({ options: [size, colour] })).toEqual([
			{ name: 'Royal blue', paint: '#2a52be' },
			{ name: 'Wine', paint: '#722f37' },
			{ name: 'Ocean', paint: null }
		])
		expect(productColours({ options: [{ title: 'Color', values: [{ value: 'Red' }, { value: 'Blue' }] }] })).toHaveLength(2)
		expect(productColours({ options: [{ name: 'Finish', type: 'Color', values: [{ value: 'Red' }, { value: 'Blue' }] }] })).toHaveLength(2)
	})

	it('says nothing for one colour, or none', () => {
		expect(productColours({ options: [{ name: 'Colour', values: [{ value: 'Red' }] }] })).toEqual([])
		expect(productColours({ options: [size] })).toEqual([])
		expect(productColours({})).toEqual([])
		expect(productColours(null)).toEqual([])
	})
})

describe('isColourOption', () => {
	it('knows the colour option by its name, since GoCommerce types every option as text', () => {
		expect(isColourOption({ title: 'Colour', type: 'text' })).toBe(true)
		expect(isColourOption({ name: 'Color', type: 'text' })).toBe(true)
		expect(isColourOption({ title: 'Size', type: 'text' })).toBe(false)
	})
})

describe('filterPaint', () => {
	it('paints a colour filter value and leaves other filters as words', () => {
		expect(filterPaint('options.Colour', 'Navy')).toBe('#1f2a52')
		expect(filterPaint('options.Colour', 'Sunset glow')).toBeNull()
		expect(filterPaint('options.Size', 'Navy')).toBeNull()
		expect(filterPaint('color', '#ff0000')).toBe('#ff0000')
	})
})

describe('colourSwatches', () => {
	it('paints the store hex, else the colour the name says, else shows the picture', () => {
		const got = colourSwatches([
			{ productId: '1', slug: 'kurta-navy', title: 'Kurta, navy', name: 'Navy', hex: '#1f3a5f' },
			{ productId: '2', slug: 'kurta-black', title: 'Kurta, black', name: 'Black', hex: '' },
			{ productId: '3', slug: 'kurta-print', title: 'Kurta, printed', name: '', hex: '', thumbnail: '/m/p.jpg' }
		])
		expect(got.map((s) => [s.slug, s.label, s.paint, s.picture])).toEqual([
			['kurta-navy', 'Navy', '#1f3a5f', null],
			['kurta-black', 'Black', '#1a1a1a', null],
			['kurta-print', 'Kurta, printed', null, '/m/p.jpg']
		])
	})

	it('draws nothing for a product on its own', () => {
		expect(colourSwatches([{ productId: '1', slug: 'a', title: 'A', name: 'Red', hex: '' }])).toEqual([])
		expect(colourSwatches(null)).toEqual([])
	})
})

describe('productChoices', () => {
	const opt = (name: string, ...values: string[]) => ({ name, values: values.map((value) => ({ value })) })

	it('counts the sizes, and calls a weight or pack a size', () => {
		expect(productChoices({ options: [opt('Size', 'S', 'M', 'L')] })).toBe('3 sizes')
		expect(productChoices({ options: [opt('Weight', '20 g', '60 g', '180 g')] })).toBe('3 sizes')
		expect(productChoices({ options: [opt('Fragrance', 'Rose', 'Sandal')] })).toBe('2 options')
	})

	it('leaves colours to the dots and says nothing for a single value', () => {
		expect(productChoices({ options: [opt('Colour', 'Red', 'Blue'), opt('Size', 'Free size')] })).toBe('')
		expect(productChoices({ options: [opt('Colour', 'Red', 'Blue'), opt('Size', 'S', ' ', 'M')] })).toBe('2 sizes')
		expect(productChoices({})).toBe('')
	})
})
