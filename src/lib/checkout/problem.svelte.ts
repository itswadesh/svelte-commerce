/**
 * The last checkout attempt's failure, for the notice on the checkout page (engine-error.ts).
 *
 * Browser only: on the server this module is shared by every request, so nothing is kept there.
 */
export const checkoutProblem = $state({ message: '', code: '' })

export function reportCheckoutProblem(problem: { message: string; code: string }) {
	if (typeof window === 'undefined') return
	checkoutProblem.message = problem.message
	checkoutProblem.code = problem.code
}

export function clearCheckoutProblem() {
	if (!checkoutProblem.message && !checkoutProblem.code) return
	checkoutProblem.message = ''
	checkoutProblem.code = ''
}
