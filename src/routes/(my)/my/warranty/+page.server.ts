import { redirect } from '@sveltejs/kit'
import type { PageServerLoad } from './$types'
import { engineFor } from '$lib/server/affiliate'
import { clientAddress } from '$lib/server/api-proxy'

type Registration = {
	id: number
	product: string
	order_number: string
	serial_number: string
	purchased_on: string
	status: 'pending' | 'approved' | 'declined'
	note: string
	expires_on: string | null
}

// The shopper's warranty registrations (GoCommerce D462), asked for with their own session: the
// engine matches them by the account's email, or its phone once proved.
export const load: PageServerLoad = async (event) => {
	const { cookies, url, fetch } = event
	const token = cookies.get('connect.sid')
	const engine = engineFor(url.hostname, fetch, clientAddress(event))
	const res = engine && token ? await engine('/x/warranty/mine', { headers: { Authorization: `Bearer ${token}` } }).catch(() => null) : null
	if (res?.status === 401) redirect(307, '/?show_auth=true&login=true')
	const registrations = res?.ok ? (((await res.json())?.data?.registrations ?? []) as Registration[]) : []
	return { registrations, failed: !res?.ok }
}
