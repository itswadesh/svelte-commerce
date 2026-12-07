import { describe, expect, it, vi } from 'vitest'

const answer = vi.hoisted(() => ({ status: 200, body: {} as unknown, paths: [] as string[] }))

vi.mock('$lib/server/affiliate', () => ({
	engineFor: () => async (path: string) => {
		answer.paths.push(path)
		return new Response(JSON.stringify(answer.body), { status: answer.status })
	}
}))

import { load } from '../src/routes/(www)/creator/[token]/+page.server'

const run = (token: string) =>
	(load as unknown as (e: object) => Promise<{ dashboard: unknown }>)({
		params: { token },
		url: new URL('https://shop.test/creator/' + token),
		fetch
	})

describe('creator dashboard page', () => {
	it('shows what the engine answers for the token', async () => {
		const dashboard = { name: 'Priya', slug: 'priya', orders: [] }
		answer.status = 200
		answer.body = { data: dashboard }
		await expect(run('tok/en')).resolves.toEqual({ dashboard })
		expect(answer.paths.at(-1)).toBe('/x/affiliates/dashboard/tok%2Fen')
	})
	it('is a 404 for a bad, replaced or switched-off link', async () => {
		answer.status = 404
		answer.body = { error: { message: 'no' } }
		await expect(run('nope')).rejects.toMatchObject({ status: 404 })
	})
})
