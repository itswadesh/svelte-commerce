import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { takesSellerApplications } from '$lib/utils/sellers'

const { load } = await import('../src/routes/(www)/auth/join-as-vendor/+page')

// The marketplace plugin on, before the store has a seller: when it needs applicants most.
const applying = { plugins: { vendorApplications: { active: true }, marketplace: { active: false } } }
const litekart = { plugins: { isMultiVendor: { active: true } } }
// A store with sellers but the plugin since switched off takes no new ones.
const closed = { plugins: { vendorApplications: { active: false }, marketplace: { active: true } } }

const open = (store: unknown) => (load as any)({ parent: async () => ({ store }) })

describe('join as a vendor', () => {
	it('is open while the store takes seller applications, and nowhere else', () => {
		expect(takesSellerApplications(applying)).toBe(true)
		expect(takesSellerApplications(litekart)).toBe(true)
		expect(takesSellerApplications(closed)).toBe(false)
		expect(takesSellerApplications({})).toBe(false)
		expect(takesSellerApplications(null)).toBe(false)
	})

	it('is a 404 on a store that takes no sellers', async () => {
		await expect(open(applying)).resolves.toEqual({})
		await expect(open(closed)).rejects.toMatchObject({ status: 404 })
		await expect(open({ plugins: {} })).rejects.toMatchObject({ status: 404 })
	})

	it('sends no password, and every link to it asks the same question', () => {
		const pageSource = readFileSync('src/routes/(www)/auth/join-as-vendor/+page.svelte', 'utf8')
		expect(pageSource).not.toMatch(/type="password"/)
		expect(pageSource).toMatch(/authService\.joinAsVendor\(/)
		for (const file of [
			'src/lib/components/auth/login-modal.svelte',
			'src/lib/components/auth/signup-modal.svelte',
			'src/routes/(www)/auth/signup/+page.svelte'
		]) {
			const source = readFileSync(file, 'utf8')
			expect(source, file).toMatch(/href="\/auth\/join-as-vendor"/)
			expect(source, file).not.toMatch(/isMultiVendor/)
			expect(source, file).toMatch(/takesSellerApplications\(page\?\.data\?\.store\)/)
		}
	})
})
