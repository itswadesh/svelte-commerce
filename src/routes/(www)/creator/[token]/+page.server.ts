import { error } from '@sveltejs/kit'
import type { PageServerLoad } from './$types'
import { engineFor } from '$lib/server/affiliate'
import { clientAddress } from '$lib/server/api-proxy'

type Money = { amount_minor: number; currency: string }

// A creator's private figures (GoCommerce D432): the engine answers only for a link the shop issued
// and has not replaced, while its Affiliates programme is on. The (www) layout keeps it noindex.
export const load: PageServerLoad = async (event) => {
	const { params, url, fetch } = event
	const engine = engineFor(url.hostname, fetch, clientAddress(event))
	const res = engine ? await engine(`/x/affiliates/dashboard/${encodeURIComponent(params.token)}`).catch(() => null) : null
	if (!res?.ok) error(404, 'This link does not open anything. Ask the shop for a new one.')
	const d = (await res.json())?.data
	if (!d) error(404, 'This link does not open anything. Ask the shop for a new one.')
	return {
		dashboard: d as {
			name: string
			slug: string
			commission_bp: number
			window_days: number
			clicks: number
			pending: Money
			earned: Money
			paid: Money
			orders: { number: string; placed_at: string; total: Money; commission: Money; status: 'pending' | 'earned' | 'void'; paid: boolean }[]
		}
	}
}
