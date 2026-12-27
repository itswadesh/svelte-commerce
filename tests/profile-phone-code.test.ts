import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { page } from '$app/state'

// Adding a phone on My profile: the code is checked once when the boxes fill, and a spent code is
// not sent again when the check finishes (it used to be, and showed an error after a success).

Element.prototype.animate ??= function () {
	const a = { onfinish: null as null | (() => void), cancel() {}, currentTime: 0, effect: null }
	queueMicrotask(() => a.onfinish?.())
	return a as unknown as Animation
}
// The code input asks the browser what CSS it supports, which jsdom does not answer.
globalThis.CSS = { ...(globalThis.CSS ?? {}), supports: () => false } as typeof CSS

const profileService = {
	requestPhoneLink: vi.fn(async () => ({ expiresInMinutes: 10, codeLength: 6 })),
	verifyPhoneLink: vi.fn(async ({ phone }: { phone: string }) => ({ phone }))
}
vi.mock('$lib/core/stores/index.js', () => ({ getUserState: () => ({ user: null, retrieveUserId: () => ({ me: null }) }) }))
vi.mock('$lib/core/services/index.js', () => ({ profileService, userService: {} }))
vi.mock('$lib/core/composables/index.js', async (real) => ({
	...(await real<object>()),
	MyProfileModule: class {
		profile = { firstName: 'Asha', lastName: 'Verma', phone: '+919876543210', phoneVerified: false }
		isLoading = false
		detailsChanged = false
		handleDetailsChange = () => {}
		saveProfile = async () => {}
	}
}))

const { default: ProfilePage } = await import('../src/routes/(my)/my/profile/+page.svelte')

describe('adding a phone on the profile', () => {
	afterEach(() => cleanup())

	it('checks the code once when the last box fills, and shows no error after it worked', async () => {
		page.data = { store: { name: 'Demo', loginType: 'BOTH' } }
		const view = render(ProfilePage)
		await fireEvent.click(screen.getByRole('button', { name: 'Verify this phone' }))
		expect(await screen.findByText(/Enter the 6-digit code/)).toBeTruthy()
		const input = view.container.querySelector('input[maxlength="6"]') as HTMLInputElement
		await fireEvent.input(input, { target: { value: '042017' } })
		await vi.waitFor(() => expect(profileService.verifyPhoneLink).toHaveBeenCalledTimes(1))
		expect(profileService.verifyPhoneLink).toHaveBeenCalledWith({ phone: '+919876543210', otp: '042017' })
		// Give the effect every chance to run again once busy clears.
		await new Promise((r) => setTimeout(r, 50))
		expect(profileService.verifyPhoneLink).toHaveBeenCalledTimes(1)
		expect(screen.queryByRole('alert')).toBeNull()
	})
})
