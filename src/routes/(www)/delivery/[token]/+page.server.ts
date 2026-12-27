import { sameOriginActions } from '$lib/server/same-origin'
import { error, fail } from '@sveltejs/kit'
import type { Actions, PageServerLoad } from './$types'
import { engineFor } from '$lib/server/affiliate'
import { clientAddress } from '$lib/server/api-proxy'
import { deliveryAnswer } from '$lib/delivery-answer'

const gone = 'This link has expired. Contact the shop about your order.'

// A failed delivery the buyer was messaged about (GoCommerce D463). The engine answers only for a
// link it sent in the last week, while the shop has the feature on. The (www) layout keeps it noindex.
export const load: PageServerLoad = async (event) => {
	const { params, url, fetch } = event
	const engine = engineFor(url.hostname, fetch, clientAddress(event))
	const res = engine ? await engine(`/x/delivery-issues/answers/${encodeURIComponent(params.token)}`).catch(() => null) : null
	if (!res?.ok) error(404, gone)
	const d = (await res.json())?.data
	if (!d) error(404, gone)
	return {
		issue: d as {
			order_number: string
			reason: string
			address: { line1: string; line2: string; city: string; state: string; postal_code: string }
			phone: string
			answer: { choice: string } | null
			answered_at: string | null
		}
	}
}

export const actions = sameOriginActions<Actions>({
	default: async (event) => {
		const { params, url, fetch, request } = event
		const answer = deliveryAnswer(await request.formData())
		if ('error' in answer) return fail(400, { message: answer.error })
		const engine = engineFor(url.hostname, fetch, clientAddress(event))
		const res = engine
			? await engine(`/x/delivery-issues/answers/${encodeURIComponent(params.token)}`, { method: 'POST', body: JSON.stringify(answer) }).catch(() => null)
			: null
		if (!res) return fail(503, { message: 'We could not save your answer. Try again in a minute.' })
		const body = await res.json().catch(() => null)
		if (!res.ok) return fail(res.status, { message: body?.error?.message ?? 'We could not save your answer.' })
		return { done: answer.choice, passed: !!body?.data?.passed }
	}
})
