import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { page } from '$app/state'

// Profile's "Your data" card and its close button follow what the connector can do: with
// exportMyData() the shopper downloads and closes here; without it the store is asked.

// jsdom has no Web Animations; the profile page flies in.
Element.prototype.animate ??= function () {
	const a = { onfinish: null as null | (() => void), cancel() {}, currentTime: 0, effect: null }
	queueMicrotask(() => a.onfinish?.())
	return a as unknown as Animation
}
const service: Record<string, unknown> = {}
vi.mock('$lib/core/stores/index.js', () => ({ getUserState: () => ({ user: null, retrieveUserId: () => ({ me: {} }) }) }))
vi.mock('$lib/core/services/index.js', () => ({ profileService: {}, userService: service }))
vi.mock('$lib/core/composables/index.js', async (real) => ({
	...(await real<object>()),
	MyProfileModule: class {
		profile = { firstName: 'Asha', lastName: 'Verma' }
		isLoading = false
		detailsChanged = false
		handleDetailsChange = () => {}
		saveProfile = async () => {}
	}
}))

const { default: ProfilePage } = await import('../src/routes/(my)/my/profile/+page.svelte')

describe("profile's Your data card", () => {
	afterEach(() => {
		cleanup()
		for (const k of Object.keys(service)) delete service[k]
	})

	it('offers the download and a close button when the connector can do both', () => {
		Object.assign(service, { exportMyData: vi.fn(), requestDeleteCode: vi.fn(), deleteUser: vi.fn() })
		page.data = { store: { name: 'Demo' } }
		const { getByTestId, getByRole, getByText } = render(ProfilePage)
		expect(getByRole('heading', { name: 'Your data' })).toBeTruthy()
		expect(getByTestId('download-my-data')).toBeTruthy()
		expect(getByText('Close my account')).toBeTruthy()
	})

	it('is absent, and the store is asked, when the connector has no exportMyData', () => {
		Object.assign(service, { deleteUser: vi.fn() })
		page.data = { store: { name: 'Demo' } }
		const { queryByTestId, queryByRole, getByText } = render(ProfilePage)
		expect(queryByRole('heading', { name: 'Your data' })).toBeNull()
		expect(queryByTestId('download-my-data')).toBeNull()
		expect(getByText('How to close it')).toBeTruthy()
		expect(getByText('The store closes an account when you ask it to.')).toBeTruthy()
	})
})
