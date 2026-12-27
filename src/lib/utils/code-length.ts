/**
 * How many digits a texted code has. The engine sends six since the end of 2026 and says so in
 * its answer (`code_length`, read by the connector as `codeLength`); an engine from before, or
 * a connector that does not pass it on yet, says nothing.
 *
 * When nothing is said, the box takes six digits, checks itself at six, and Continue also takes
 * four, so a 4-digit code sent just before the change, or by an engine not yet updated, still
 * signs in with one tap.
 */
export const NEW_CODE_LENGTH = 6
const OLD_CODE_LENGTH = 4

/** The length the engine named in its answer to a code request, or null when it named none. */
export function codeLengthFrom(sent: unknown): number | null {
	const n = (sent as { codeLength?: unknown } | null | undefined)?.codeLength
	return n === OLD_CODE_LENGTH || n === NEW_CODE_LENGTH ? n : null
}

/** How many boxes to draw. */
export function codeBoxes(expected: number | null): number {
	return expected ?? NEW_CODE_LENGTH
}

/** Whether the code is whole, so Continue can check it. */
export function codeComplete(code: string, expected: number | null): boolean {
	if (!/^\d+$/.test(code)) return false
	return expected ? code.length === expected : code.length === NEW_CODE_LENGTH || code.length === OLD_CODE_LENGTH
}

/** Whether to check the code by itself as it lands: only when every box is filled. */
export function codeFilled(code: string, expected: number | null): boolean {
	return /^\d+$/.test(code) && code.length === codeBoxes(expected)
}

/** A code Chrome read from the text (Web OTP), when it is one of the lengths the engine sends. */
export function isCodeShape(code: string | undefined | null): code is string {
	return !!code && /^(\d{4}|\d{6})$/.test(code)
}
