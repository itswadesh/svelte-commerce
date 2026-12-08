import { describe, expect, it, vi } from 'vitest'
import { hasSellers } from '$lib/utils/sellers'

vi.mock('$lib/core/services', () => ({
	VendorService: class {
		list = async () => ({ data: [{ slug: 'asha' }], count: 1 })
		getVendor = async (slug: string) => (slug === 'asha' ? { slug } : null)
	}
}))

const { load: vendorsLoad } = await import('../src/routes/(www)/vendors/+page')
const { load: storeLoad } = await import('../src/routes/(www)/store/[slug]/+page')

const gocommerce = { plugins: { marketplace: { active: true } } }
const litekart = { plugins: { isMultiVendor: { active: true } } }
const single = { plugins: { marketplace: { active: false } } }

const vendors = (store: unknown) =>
	(vendorsLoad as any)({ fetch, url: new URL('http://shop.test/vendors'), parent: async () => ({ store }) })
const sellerPage = (store: unknown, slug = 'asha') =>
	(storeLoad as any)({ fetch, params: { slug }, parent: async () => ({ store }) })

describe('seller pages', () => {
	it('exist on a store with sellers (GoCommerce) or a multi-vendor one, and nowhere else', () => {
		expect(hasSellers(gocommerce)).toBe(true)
		expect(hasSellers(litekart)).toBe(true)
		expect(hasSellers(single)).toBe(false)
		expect(hasSellers({})).toBe(false)
		expect(hasSellers(null)).toBe(false)
	})

	it('/vendors lists the sellers when the store has some, and is a 404 when it has none', async () => {
		expect((await vendors(gocommerce)).vendors.data).toEqual([{ slug: 'asha' }])
		expect((await vendors(litekart)).vendors.count).toBe(1)
		await expect(vendors(single)).rejects.toMatchObject({ status: 404 })
	})

	it("/store/[slug] shows the seller when the store has sellers, and is a 404 otherwise", async () => {
		expect((await sellerPage(gocommerce)).vendor).toEqual({ slug: 'asha' })
		await expect(sellerPage(gocommerce, 'nobody')).rejects.toMatchObject({ status: 404 })
		await expect(sellerPage(single)).rejects.toMatchObject({ status: 404 })
	})
})
