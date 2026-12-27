import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { page } from '$app/state'

// All In One Store, 7 Dec 2026: a name saved in Profile settings kept "Hi, User!" on the account page.

// jsdom has no Web Animations; the profile page flies in.
Element.prototype.animate ??= function () {
	const a = { onfinish: null as null | (() => void), cancel() {}, currentTime: 0, effect: null }
	queueMicrotask(() => a.onfinish?.())
	return a as unknown as Animation
}
const userState: { user: any; retrieveUserId: () => { me: any } } = {
	user: null,
	retrieveUserId: () => ({ me: { userId: '9', firstName: 'Asha', lastName: 'Verma', name: 'Asha Verma' } })
}
const saved: unknown[] = []
vi.mock('$lib/core/stores/index.js', () => ({ getUserState: () => userState }))
vi.mock('$lib/core/services/index.js', () => ({ profileService: {}, userService: {} }))
vi.mock('$lib/core/composables/index.js', async (real) => ({
	...(await real<object>()),
	MyProfileModule: class {
		profile = { firstName: 'Asha', lastName: 'Verma' }
		isLoading = false
		detailsChanged = true
		handleDetailsChange = () => {}
		saveProfile = async () => {
			saved.push({ ...this.profile })
		}
	}
}))

const { default: MyPage } = await import('../src/routes/(my)/my/+page.svelte')
const { default: ProfilePage } = await import('../src/routes/(my)/my/profile/+page.svelte')

describe("the account's greeting", () => {
	afterEach(() => cleanup())

	it('says the first and last name, or User when there is none', () => {
		page.data = { store: { name: 'Demo' } }
		userState.user = { userId: '9', firstName: 'Asha', lastName: 'Verma' }
		render(MyPage)
		expect(screen.getByRole('heading', { name: 'Hi, Asha Verma!' })).toBeTruthy()
		cleanup()
		userState.user = { userId: '9', firstName: '', lastName: '' }
		render(MyPage)
		expect(screen.getByRole('heading', { name: 'Hi, User!' })).toBeTruthy()
	})

	it('takes the saved name at once, without a reload', async () => {
		page.data = { store: { name: 'Demo', loginType: 'EMAIL' } }
		userState.user = { userId: '9', firstName: '', lastName: '' }
		render(ProfilePage)
		await fireEvent.click(screen.getAllByRole('button', { name: /save/i }).at(-1)!)
		await vi.waitFor(() => expect(userState.user.firstName).toBe('Asha'))
		expect(saved).toHaveLength(1)
		expect(userState.user.lastName).toBe('Verma')
	})
})
