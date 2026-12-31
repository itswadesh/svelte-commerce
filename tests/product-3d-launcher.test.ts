import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, waitFor } from '@testing-library/svelte'
import Launcher from '$lib/components/product-3d/product-3d-launcher.svelte'
import type { ProductView } from '$lib/product/views-3d'

// jsdom has no Web Animations; the stage's open and close need one, and the close its onfinish.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
Element.prototype.animate ??= function () {
	const animation = { finished: Promise.resolve(), cancel() {}, onfinish: null as null | (() => void) }
	queueMicrotask(() => animation.onfinish?.())
	return animation
} as any

// The stages stand in for three.js and the frames: each reports what the test sets, and the keys
// the viewer passes on are recorded.
const stage = vi.hoisted(() => ({ outcome: 'ready' as 'ready' | 'error', turned: [] as number[][], zoomed: [] as number[] }))
function fakeStage(_anchor: unknown, props: { onready?: () => void; onerror?: (e: unknown) => void }) {
	queueMicrotask(() => (stage.outcome === 'ready' ? props.onready?.() : props.onerror?.(new Error('bad file'))))
	return { turn: (x: number, y = 0) => stage.turned.push([x, y]), zoom: (d: number) => stage.zoomed.push(d), reset() {} }
}
vi.mock('$lib/components/product-3d/model-stage.svelte', () => ({ default: fakeStage }))
vi.mock('$lib/components/product-3d/spin-stage.svelte', () => ({ default: fakeStage }))

const model: ProductView = {
	variantId: null,
	kind: 'model',
	model: { url: '/backend/media/ring.glb', mime: 'model/gltf-binary', sizeBytes: 1, sizeMm: null, anchors: [] },
	frames: [],
	poster: { url: '/backend/media/poster.png', alt: '' }
}
const spin: ProductView = { variantId: '11', kind: 'spin', model: null, frames: [{ url: '/backend/media/1.png', alt: '' }], poster: null }

describe('the 3D and 360° view button', () => {
	it('shows nothing for a product with no view', () => {
		const { queryByTestId } = render(Launcher, { views: [], title: 'Gold band ring' })
		expect(queryByTestId('product-3d-button')).toBeNull()
	})

	it("names the chosen variant's view", async () => {
		const { getByTestId, rerender } = render(Launcher, { views: [model, spin], variantId: '10', title: 'Gold band ring' })
		expect(getByTestId('product-3d-button').textContent).toContain('3D view')
		await rerender({ views: [model, spin], variantId: '11', title: 'Gold band ring' })
		expect(getByTestId('product-3d-button').textContent).toContain('360° view')
	})

	it('opens a labelled stage that takes the keys, and Esc gives the photos back', async () => {
		stage.outcome = 'ready'
		stage.turned = []
		stage.zoomed = []
		const { getByTestId, getByRole, queryByRole } = render(Launcher, { views: [model], title: 'Gold band ring' })
		await fireEvent.click(getByTestId('product-3d-button'))
		const surface = getByRole('application', { name: '3D view of Gold band ring, use arrow keys to turn' })
		await waitFor(() => expect(surface.getAttribute('aria-busy')).toBe('false'))
		expect(document.activeElement).toBe(surface)
		await fireEvent.keyDown(surface, { key: 'ArrowRight' })
		await fireEvent.keyDown(surface, { key: 'ArrowUp' })
		await fireEvent.keyDown(surface, { key: '+' })
		await fireEvent.keyDown(surface, { key: '-' })
		expect(stage.turned).toEqual([
			[1, 0],
			[0, -1]
		])
		expect(stage.zoomed).toEqual([1, -1])
		expect(getByRole('button', { name: 'Close the 3D view' })).toBeTruthy()
		await fireEvent.keyDown(surface, { key: 'Escape' })
		await waitFor(() => expect(queryByRole('application')).toBeNull())
		expect(document.activeElement).toBe(getByTestId('product-3d-button'))
	})

	it('falls back to the photos with a short word when the view cannot load', async () => {
		stage.outcome = 'error'
		const { getByTestId, getByRole, queryByRole } = render(Launcher, { views: [model], title: 'Gold band ring' })
		await fireEvent.click(getByTestId('product-3d-button'))
		await waitFor(() => expect(queryByRole('application')).toBeNull())
		expect(getByRole('status').textContent).toContain('The 3D view could not load, so here are the photos.')
		expect(getByTestId('product-3d-button')).toBeTruthy()
	})
})
