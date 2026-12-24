import { redirect } from '@sveltejs/kit'
import { signedInFromMeCookie } from '$lib/core/utils/session-cookie'
import type { PageServerLoad } from './$types'

// The wishlist of a shopper who has not signed in. A signed-in shopper's lives with their account.
// The page the server draws carries no list (it is in the browser), so it is the same for everyone.
export const load: PageServerLoad = async ({ cookies }) => {
	if (signedInFromMeCookie(cookies.get('me'))) redirect(303, '/my/wishlist')
	return {}
}
