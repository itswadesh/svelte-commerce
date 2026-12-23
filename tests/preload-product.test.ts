import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The module remembers that it has fetched the code once per visit, so each test takes a fresh copy.
const fresh = async () => {
	vi.resetModules()
	return import('$lib/product/preload-product')
}

const links = (...hrefs: string[]) => {
	document.body.innerHTML = hrefs.map((h) => `<a href="${h}">x</a>`).join('')
}

describe('productLinkToPreload', () => {
	it('takes the first product link on a page that is not a product', async () => {
		const { productLinkToPreload } = await fresh()
		links('/categories/pickles', '/products/acid?variant_id=2', '/products/neeraj-aachar')
		expect(productLinkToPreload(document, '/')).toBe('/products/acid')
	})

	it('skips links that are not a product page', async () => {
		const { productLinkToPreload } = await fresh()
		links('/products', '/products/', '/products/a/reviews')
		expect(productLinkToPreload(document, '/categories/pickles')).toBeNull()
	})

	it('asks for nothing on a product page, whose code is already loaded', async () => {
		const { productLinkToPreload } = await fresh()
		links('/products/acid')
		expect(productLinkToPreload(document, '/products/neeraj-aachar')).toBeNull()
	})
})

describe('preloadProductPage', () => {
	beforeEach(() => {
		vi.useFakeTimers()
		window.history.replaceState({}, '', '/')
	})
	afterEach(() => {
		vi.useRealTimers()
		Reflect.deleteProperty(navigator, 'connection')
	})

	it('fetches the product page code once the page is idle, and only once', async () => {
		const { preloadProductPage } = await fresh()
		links('/products/acid')
		const preload = vi.fn(() => Promise.resolve())
		preloadProductPage(preload)
		expect(preload).not.toHaveBeenCalled()
		await vi.runAllTimersAsync()
		expect(preload).toHaveBeenCalledWith('/products/acid')
		preloadProductPage(preload)
		await vi.runAllTimersAsync()
		expect(preload).toHaveBeenCalledTimes(1)
	})

	it('waits for a page with a product link', async () => {
		const { preloadProductPage } = await fresh()
		links('/pages/about')
		const preload = vi.fn(() => Promise.resolve())
		preloadProductPage(preload)
		await vi.runAllTimersAsync()
		expect(preload).not.toHaveBeenCalled()
		links('/products/acid')
		preloadProductPage(preload)
		await vi.runAllTimersAsync()
		expect(preload).toHaveBeenCalledWith('/products/acid')
	})

	it('tries again after a failed fetch', async () => {
		const { preloadProductPage } = await fresh()
		links('/products/acid')
		const preload = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined)
		preloadProductPage(preload)
		await vi.runAllTimersAsync()
		preloadProductPage(preload)
		await vi.runAllTimersAsync()
		expect(preload).toHaveBeenCalledTimes(2)
	})

	it('leaves a phone on Save-Data alone', async () => {
		const { preloadProductPage } = await fresh()
		Object.defineProperty(navigator, 'connection', { value: { saveData: true }, configurable: true })
		links('/products/acid')
		const preload = vi.fn(() => Promise.resolve())
		preloadProductPage(preload)
		await vi.runAllTimersAsync()
		expect(preload).not.toHaveBeenCalled()
	})
})
