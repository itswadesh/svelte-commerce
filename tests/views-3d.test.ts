import { describe, expect, it, vi } from 'vitest'
import {
	frameWidth,
	loadProductViews,
	nearestLoaded,
	pickView,
	placeEngravings,
	spinLoadOrder,
	turnFrame,
	type ProductView
} from '$lib/product/views-3d'

const model: ProductView = {
	variantId: null,
	kind: 'model',
	model: {
		url: '/backend/media/ring.glb',
		mime: 'model/gltf-binary',
		sizeBytes: 39924,
		sizeMm: { x: 20.4, y: 20.4, z: 2.4 },
		anchors: [{ name: 'inside', position: [0.0078, 0, 0], normal: [-1, 0, 0] }]
	},
	frames: [],
	poster: { url: '/backend/media/poster.png', alt: '' }
}
const spin: ProductView = {
	variantId: '34',
	kind: 'spin',
	model: null,
	frames: Array.from({ length: 24 }, (_, i) => ({ url: `/backend/media/${i}.png`, alt: '' })),
	poster: null
}

const on = { list: async () => ({ data: [{ key: 'wishlist' }, { key: 'product-3d' }] }) }
const off = { list: async () => ({ data: [{ key: 'wishlist' }] }) }

describe('pickView', () => {
	it("shows the chosen variant's own view", () => {
		expect(pickView([model, spin], '34')).toBe(spin)
		expect(pickView([model, spin], 34)).toBe(spin)
	})

	it('falls back to the view for every variant', () => {
		expect(pickView([model, spin], '35')).toBe(model)
		expect(pickView([spin, model], null)).toBe(model)
		expect(pickView([model, spin], '')).toBe(model)
	})

	it('shows nothing when no view fits', () => {
		expect(pickView([spin], '35')).toBeNull()
		expect(pickView([], '34')).toBeNull()
		expect(pickView(null, '34')).toBeNull()
	})
})

describe('loadProductViews', () => {
	it('asks by slug while the store lists the plugin', async () => {
		const bySlug = vi.fn(async () => ({ productId: '12', views: [model, spin] }))
		expect(await loadProductViews({ product3dService: { bySlug }, pluginService: on }, 'gold-ring')).toEqual([model, spin])
		expect(bySlug).toHaveBeenCalledWith('gold-ring')
	})

	it('asks nothing while the plugin is off', async () => {
		const bySlug = vi.fn(async () => ({ productId: '12', views: [model] }))
		expect(await loadProductViews({ product3dService: { bySlug }, pluginService: off }, 'gold-ring')).toEqual([])
		expect(bySlug).not.toHaveBeenCalled()
	})

	it('asks nothing when the plugin list cannot be read', async () => {
		const bySlug = vi.fn(async () => ({ productId: '12', views: [model] }))
		const broken = { list: async () => Promise.reject(new Error('503')) }
		expect(await loadProductViews({ product3dService: { bySlug }, pluginService: broken }, 'gold-ring')).toEqual([])
		expect(bySlug).not.toHaveBeenCalled()
	})

	it("reads the engine's 404 and any failure as no view", async () => {
		const missing = { bySlug: async () => null }
		expect(await loadProductViews({ product3dService: missing, pluginService: on }, 'plain-ring')).toEqual([])
		const notFound = Object.assign(new Error('not found'), { status: 404 })
		const failing = { bySlug: async () => Promise.reject(notFound) }
		expect(await loadProductViews({ product3dService: failing, pluginService: on }, 'plain-ring')).toEqual([])
	})

	it('needs a connector that has the service', async () => {
		expect(await loadProductViews({ pluginService: on }, 'gold-ring')).toEqual([])
		expect(await loadProductViews({ product3dService: {}, pluginService: on }, 'gold-ring')).toEqual([])
	})

	it('leaves out a view with nothing to show', async () => {
		const empty = { ...spin, frames: [] }
		const noFile = { ...model, model: null }
		const bySlug = async () => ({ productId: '12', views: [empty, noFile, model] })
		expect(await loadProductViews({ product3dService: { bySlug }, pluginsService: on }, 'gold-ring')).toEqual([model])
	})
})

describe('placeEngravings', () => {
	const anchors = model.model!.anchors

	it('puts each engraving on the anchor of its name', () => {
		const e = { anchor: 'inside', lines: ['Asha', 'Ravi'], font: { family: 'Great Vibes' } }
		expect(placeEngravings(anchors, [e])).toEqual([{ key: 'inside', engraving: e, anchor: anchors[0] }])
	})

	it('ignores one whose anchor the model lacks, blank lines, and a second at the same anchor', () => {
		expect(
			placeEngravings(anchors, [
				{ anchor: 'front', lines: ['A'] },
				{ anchor: 'inside', lines: ['  ', ''] }
			])
		).toEqual([])
		expect(placeEngravings([], [{ anchor: 'inside', lines: ['A'] }])).toEqual([])
		expect(placeEngravings(anchors, undefined)).toEqual([])
		const first = { anchor: 'inside', lines: ['A'] }
		expect(placeEngravings(anchors, [first, { anchor: 'inside', lines: ['B'] }]).map((p) => p.engraving)).toEqual([first])
	})
})

describe('spin frames', () => {
	it('fetches every frame once, coarse turn first', () => {
		const order = spinLoadOrder(24)
		expect(order.slice(0, 4)).toEqual([0, 12, 6, 18])
		expect([...order].sort((a, b) => a - b)).toEqual(Array.from({ length: 24 }, (_, i) => i))
		expect(new Set(spinLoadOrder(37)).size).toBe(37)
		expect(spinLoadOrder(0)).toEqual([])
	})

	it('turns round the end either way', () => {
		expect(turnFrame(23, 1, 24)).toBe(0)
		expect(turnFrame(0, -1, 24)).toBe(23)
		expect(turnFrame(5, 50, 24)).toBe(7)
	})

	it('shows the nearest frame that has arrived', () => {
		const loaded = new Set([0, 12])
		expect(nearestLoaded(12, loaded, 24)).toBe(12)
		expect(nearestLoaded(10, loaded, 24)).toBe(12)
		expect(nearestLoaded(22, loaded, 24)).toBe(0)
	})

	it("asks the resizer for the gallery's own widths", () => {
		expect(frameWidth(360, 1)).toBe(480)
		expect(frameWidth(360, 3)).toBe(768)
		expect(frameWidth(700, 2)).toBe(1280)
		expect(frameWidth(1200, 2)).toBe(1280)
	})
})
