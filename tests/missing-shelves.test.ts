import { describe, expect, it, vi } from 'vitest'
import { featuredAlongsideNewest, skipMissingShelves } from '../src/lib/core/connectors/missing-shelves'

function services(collectionSlugs: string[] | Error) {
	const products = {
		list: vi.fn(async (args: object) => ({ from: 'list', args })),
		listFeaturedProducts: vi.fn(async (_args?: object) => ({ from: 'featured' })),
		listTrendingProducts: vi.fn(async (_args?: object) => ({ from: 'trending' }))
	}
	const collections = {
		list: vi.fn(async () => {
			if (collectionSlugs instanceof Error) throw collectionSlugs
			return { data: collectionSlugs.map((slug) => ({ slug })) }
		})
	}
	skipMissingShelves(products as never, collections as never)
	return { products, collections }
}

describe('skipMissingShelves', () => {
	it('goes straight to the newest products for a shelf the store has no collection for', async () => {
		const { products, collections } = services(['summer'])
		expect(await products.listFeaturedProducts({ page: 1, sort: '-createdAt' } as never)).toEqual({
			from: 'list',
			args: { page: 1, sort: '-createdAt', limit: undefined }
		})
		expect(await products.listTrendingProducts({ page: 2 } as never)).toMatchObject({ from: 'list' })
		expect(collections.list).toHaveBeenCalledTimes(1)
	})

	it('asks for a shelf the store has', async () => {
		const { products } = services(['featured'])
		expect(await products.listFeaturedProducts({ page: 1 } as never)).toEqual({ from: 'featured' })
		expect(await products.listTrendingProducts({ page: 1 } as never)).toMatchObject({ from: 'list' })
	})

	it('asks for every shelf when the collections cannot be listed', async () => {
		const { products } = services(new Error('down'))
		expect(await products.listFeaturedProducts({} as never)).toEqual({ from: 'featured' })
		expect(await products.listTrendingProducts({} as never)).toEqual({ from: 'trending' })
	})
})

// Shaped like the GoCommerce connector: the shelf falls back through this.list after a 404.
function connector(hasFeatured: boolean) {
	const engine = vi.fn(async (path: string) => {
		if (path === 'featured' && !hasFeatured) throw Object.assign(new Error('404'), { status: 404 })
		return { from: path }
	})
	return {
		engine,
		list: vi.fn(async (_args: object) => engine('products')),
		async listFeaturedProducts(this: { list: (a: object) => Promise<unknown> }, args: object) {
			try {
				return await engine('featured')
			} catch {
				return this.list(args)
			}
		}
	}
}

describe('featuredAlongsideNewest', () => {
	const args = { page: 1, sort: '-createdAt', limit: 24 }

	it('asks for the newest products alongside the collection and answers the 404 with them', async () => {
		const products = connector(false)
		const listed = products.list
		const pending = featuredAlongsideNewest(products as never, args)
		// Both requests are out before either answers: no second round trip after the 404.
		expect(products.engine.mock.calls.map((c) => c[0])).toEqual(['products', 'featured'])
		expect(await pending).toEqual({ from: 'products' })
		expect(listed).toHaveBeenCalledTimes(1)
		expect(listed).toHaveBeenCalledWith(args)
		expect(products.engine).toHaveBeenCalledTimes(2)
	})

	it('keeps a store\'s own "featured" collection', async () => {
		expect(await featuredAlongsideNewest(connector(true) as never, args)).toEqual({ from: 'featured' })
	})
})
