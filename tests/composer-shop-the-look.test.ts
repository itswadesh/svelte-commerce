import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render } from '@testing-library/svelte'
import { flushSync } from 'svelte'
import { hexColor, lookItems } from '$lib/composer/helpers'
import { lookBuy, withChoice } from '$lib/composer/look-buy'
import { SECTIONS, SECTION_TYPES, loadSections } from '$lib/composer/registry'
import ShopTheLook from '$lib/composer/sections/ShopTheLook.svelte'

// Each section's code loads on demand (registry.ts); these tests want them all.
await loadSections(Object.keys(SECTION_TYPES))

vi.mock('$lib/core/stores/index.js', () => ({ getCartState: () => ({ isUpdatingCart: false, addOrUpdate: vi.fn(async () => true) }) }))

const section = (settings: Record<string, unknown>, products: any[] = []) => ({ id: 'l', type: 'shop-the-look', settings, products })

describe('shop the look line-up (D282)', () => {
	it('is drawn for the engine type', () => {
		expect(SECTIONS['shop-the-look']).toBe(ShopTheLook)
	})

	it('keeps looks with a picture, each with its own products in the shop order', () => {
		const looks = lookItems(
			section(
				{
					looks: [
						{ image: '/a.webp', name: 'Festive', products: [9, 7, 404] },
						{ name: 'No picture yet', products: [7] },
						{ image: 'javascript:alert(1)' },
						{ image: '/b.webp', products: [] }
					]
				},
				[{ id: '7' }, { id: '9' }]
			)
		)
		expect(looks.map((l) => l.image)).toEqual(['/a.webp', '/b.webp'])
		expect(looks[0].products.map((p) => p.id)).toEqual(['9', '7'])
		expect(looks[0].alt).toBe('Festive')
		expect(looks[1].label).toBe('Look 4')
		expect(lookItems(section({ looks: 'nope' }))).toEqual([])
	})

	it('reads a colour only as #rrggbb', () => {
		expect(hexColor('#F4efe8')).toBe('#F4efe8')
		expect(hexColor('red;background:url(x)')).toBe('')
	})

	it('draws nothing without a look to show', () => {
		const { container } = render(ShopTheLook, { section: section({ looks: [{ name: 'Empty' }] }) })
		expect(container.querySelector('section')).toBeNull()
	})

	it('shows every look at once, each with its pieces, prices and one Add', () => {
		const { container, getAllByRole } = render(ShopTheLook, {
			section: section(
				{
					looks: [
						{ image: '/a.webp', name: 'Festive', products: [1] },
						{ image: '/b.webp', name: 'Office', products: [2, 3] }
					]
				},
				[
					{
						id: '1',
						slug: 'lehenga',
						title: 'Lehenga',
						price: 100,
						mrp: 150,
						options: [{ name: 'Colour' }, { name: 'Size' }],
						variants: [
							{ id: 'a', title: 'Pink / S', price: 100, stock: 2 },
							{ id: 'b', title: 'Pink / M', price: 100, stock: 0, manageInventory: true }
						]
					},
					{ id: '2', slug: 'shirt', title: 'Shirt', price: 40, variants: [{ id: 'c', price: 40, stock: 3 }] },
					{ id: '3', slug: 'gone', title: 'Gone', price: 10, hasStock: false }
				]
			)
		})
		expect([...container.querySelectorAll('.stl__name')].map((h) => h.textContent)).toEqual(['Festive', 'Office'])
		expect([...container.querySelectorAll('.stl__count')].map((c) => c.textContent)).toEqual(['1 piece', '2 pieces'])
		expect(container.querySelectorAll('.sli')).toHaveLength(3)
		// A piece in several colours and sizes asks which, and marks the sold-out one.
		const pick = container.querySelector('select') as HTMLSelectElement
		expect(pick.options[0].textContent).toBe('Colour / size')
		expect(pick.options[2].disabled).toBe(true)
		expect(container.querySelector('.sli__mrp')).not.toBeNull()
		expect(getAllByRole('button', { name: /^Add .* to bag$/ }).map((b) => b.getAttribute('aria-label'))).toEqual([
			'Add Lehenga to bag',
			'Add Shirt to bag'
		])
		expect(container.querySelector('.sli__out')?.textContent).toBe('Out of stock')
		const imgs = container.querySelectorAll('.stl__img')
		expect([...imgs].every((i) => i.getAttribute('width') && i.getAttribute('height'))).toBe(true)
		expect(imgs[1].getAttribute('loading')).toBe('lazy')
	})

	it('asks for a colour and size before adding, instead of adding the first one', async () => {
		const { container, getByRole } = render(ShopTheLook, {
			section: section({ looks: [{ image: '/a.webp', name: 'Festive', products: [1] }] }, [
				{
					id: '1',
					slug: 'l',
					title: 'Lehenga',
					price: 100,
					options: [{ name: 'Size' }],
					variants: [
						{ id: 'a', title: 'S', price: 100, stock: 1 },
						{ id: 'b', title: 'M', price: 100, stock: 1 }
					]
				}
			])
		})
		await fireEvent.click(getByRole('button', { name: 'Add Lehenga to bag' }))
		flushSync()
		expect(container.querySelector('.sli__note')?.textContent).toBe('Pick size first')
		expect(container.querySelector('select')?.getAttribute('aria-invalid')).toBe('true')
	})

	it('reads how a piece is bought from its variants', () => {
		const buy = lookBuy({
			price: 5,
			options: [{ name: 'Colour' }, { name: 'Size' }],
			variants: [
				{ id: 1, title: 'Red / S', price: 5, stock: 1 },
				{ id: 2, title: 'Red / L', price: 7, stock: 1 },
				{ id: 3, active: false, price: 1 }
			]
		})
		expect(buy.choices.map((c) => c.label)).toEqual(['Red / S', 'Red / L'])
		expect(buy.prompt).toBe('Choose colour and size')
		expect(buy.mustChoose).toBe(true)
		expect(buy.from).toBe(5)
		expect(lookBuy({ price: 9, variants: [{ id: 1, price: 9 }] }).mustChoose).toBe(false)
		expect(lookBuy({ variants: [{ id: 1, stock: 0, manageInventory: true }] }).soldOut).toBe(true)
		expect(lookBuy({ hasStock: false }).soldOut).toBe(true)
		expect(lookBuy({ price: 3 }).soldOut).toBe(false)
	})

	it('puts the chosen variant first for the bag', () => {
		const p = {
			id: 'p',
			variants: [
				{ id: 'a', stock: 0, manageInventory: true },
				{ id: 'b', stock: 4 }
			]
		}
		expect(withChoice(p, 'b').variants[0].id).toBe('b')
		expect(withChoice(p, null).variants[0].id).toBe('b')
		expect(withChoice({ id: 'q' }, null)).toEqual({ id: 'q' })
	})
})
