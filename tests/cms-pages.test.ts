import { describe, expect, it, vi } from 'vitest'

// Which shop each call is for, as the connector reads it from the request host.
let shop = 'a'
const published: Record<string, string[]> = { a: ['privacy-policy'], b: ['about-us'] }
const titled: Record<string, Record<string, string>> = { a: {}, b: { returns: 'Replacements, Returns & Refunds', shipping: 'Delivery Information' } }
const list = vi.fn(async () => ({ data: published[shop].map((slug) => ({ slug, name: titled[shop][slug] })) }))
vi.mock('$lib/core/services/index.js', () => ({ pageService: { list, getOne: vi.fn() } }))

const { cmsPathOf, isCmsPageResolvable, keepResolvableLinks, policyLabel, publishedCmsSlugs, publishedCmsTitles, resolvableHref, withoutBlogLinks, withoutRepeatedPages } = await import('$lib/components/common/cms-pages')

describe('keepResolvableLinks', () => {
	// A new GoCommerce store's footer: six standard pages, all drafts until the merchant publishes.
	const footer = [
		{ name: 'About us', link: '/about-us' },
		{ name: 'Contact us', link: '/contact-us' },
		{ name: 'Privacy policy', link: '/privacy-policy' },
		{ name: 'Terms and conditions', link: '/terms-and-conditions' },
		{ name: 'Shipping policy', link: '/shipping-policy' },
		{ name: 'Refund and returns policy', link: '/refund-policy' }
	]

	it('hides every page the store has not published, and never the contact form', () => {
		expect(keepResolvableLinks(footer, []).map((l) => l.link)).toEqual(['/contact-us'])
		expect(keepResolvableLinks(footer, ['privacy-policy', 'refund-policy']).map((l) => l.link)).toEqual([
			'/contact-us',
			'/privacy-policy',
			'/refund-policy'
		])
	})

	it('knows those pages under the names a backend menu uses', () => {
		// An older store's default footer, and a page item as the connector writes it.
		const links = [
			{ name: 'Privacy policy', link: '/pages/privacy' },
			{ name: 'About', link: '/p/about-us' },
			{ name: 'Terms', link: '/terms-and-conditions/' },
			{ name: 'Gift wrap', link: '/p/gift-wrap' },
			{ name: 'Search', link: '/search' },
			{ name: 'Blog', link: 'https://blog.example/about-us' }
		]
		expect(keepResolvableLinks(links, []).map((l) => l.name)).toEqual(['Gift wrap', 'Search', 'Blog'])
		expect(keepResolvableLinks(links, ['privacy-policy', 'about-us', 'terms-and-conditions'])).toHaveLength(6)
	})

	it('leaves a malformed link to the router rather than throwing', () => {
		expect(isCmsPageResolvable('/pages/%E0', [])).toBe(true)
	})
})

describe('publishedCmsSlugs', () => {
	it('answers each shop with its own pages', async () => {
		shop = 'a'
		expect(await publishedCmsSlugs('a.example')).toEqual(['privacy-policy'])
		shop = 'b'
		expect(await publishedCmsSlugs('b.example')).toEqual(['about-us'])
		// Remembered: asking shop a again does not ask the backend.
		expect(await publishedCmsSlugs('a.example')).toEqual(['privacy-policy'])
		expect(list).toHaveBeenCalledTimes(2)
	})

	it('picks up a page published since, once the minute is up', async () => {
		vi.useFakeTimers({ now: Date.now() })
		shop = 'a'
		published.a = ['privacy-policy', 'about-us']
		expect(await publishedCmsSlugs('a.example')).toEqual(['privacy-policy'])
		vi.advanceTimersByTime(61_000)
		expect(await publishedCmsSlugs('a.example')).toEqual(['privacy-policy', 'about-us'])
		vi.useRealTimers()
	})
})

describe('a policy page under its short name', () => {
	it("counts a store's `returns`, `shipping` and `about` pages as the long routes", () => {
		const slugs = ['about', 'shipping', 'returns']
		expect(isCmsPageResolvable('/refund-policy', slugs)).toBe(true)
		expect(isCmsPageResolvable('/shipping-policy', slugs)).toBe(true)
		expect(isCmsPageResolvable('/about-us', slugs)).toBe(true)
		expect(isCmsPageResolvable('/privacy-policy', slugs)).toBe(false)
		expect(cmsPathOf('/p/returns')).toBe('/refund-policy')
		expect(cmsPathOf('/p/lookbook')).toBeNull()
	})

	it('links each page once, whichever name came first', () => {
		const columns = [
			{ name: 'Help', items: [{ name: 'About us', link: '/about-us' }, { name: 'Contact', link: '/contact-us' }] },
			{ name: 'Pages', items: [{ name: 'About', link: '/p/about' }] },
			{ name: 'Shop', items: [{ name: 'Returns', link: '/p/returns' }, { name: 'Note' }] }
		]
		expect(withoutRepeatedPages(columns)).toEqual([
			{ name: 'Help', items: [{ name: 'About us', link: '/about-us' }, { name: 'Contact', link: '/contact-us' }] },
			{ name: 'Shop', items: [{ name: 'Returns', link: '/p/returns' }, { name: 'Note' }] }
		])
	})
})

describe('withoutBlogLinks', () => {
	// D586: the blog is a plugin; while it is off /blog is a 404, so no footer links there.
	const links = [{ link: '/blog' }, { link: '/blog/summer' }, { link: '/blogger' }, { href: '/products' }]
	it('drops /blog and its posts while the blog is off, and nothing else', () => {
		expect(withoutBlogLinks(links, false)).toEqual([{ link: '/blogger' }, { href: '/products' }])
	})
	it('keeps every link once the blog is on', () => {
		expect(withoutBlogLinks(links, true)).toEqual(links)
	})
})

describe('resolvableHref', () => {
	// demo.shopnx.in's announcement strip linked /about-us, which that store never published.
	it('drops a link to an unpublished page and keeps every other link', () => {
		expect(resolvableHref('/about-us', [])).toBeNull()
		expect(resolvableHref('/p/about', [])).toBeNull()
		expect(resolvableHref('/about-us', ['about'])).toBe('/about-us')
		expect(resolvableHref('/products', [])).toBe('/products')
		expect(resolvableHref('https://example.com/about-us', [])).toBe('https://example.com/about-us')
		expect(resolvableHref(null, ['about-us'])).toBeNull()
	})
})

describe('policy link labels', () => {
	it("uses the merchant's own title for the page, whichever name it is stored under", async () => {
		shop = 'b'
		published.b = ['returns', 'shipping']
		const titles = await publishedCmsTitles('titles.example')
		expect(policyLabel('/shipping-policy', titles, 'Shipping and delivery')).toBe('Delivery Information')
		expect(policyLabel('/refund-policy', titles, 'Refunds')).toBe('Replacements, Returns & Refunds')
		published.b = ['about-us']
	})

	it('falls back to the short label when the store gave the page no title or no page', async () => {
		shop = 'a'
		const titles = await publishedCmsTitles('untitled.example')
		expect(policyLabel('/refund-policy', titles, 'Refunds')).toBe('Refunds')
		expect(policyLabel('/refund-policy', undefined, 'Refunds')).toBe('Refunds')
		expect(policyLabel('/refund-policy', { '/refund-policy': '  ' }, 'Refunds')).toBe('Refunds')
	})
})
