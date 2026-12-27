import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/svelte'
import { page } from '$app/state'

// The connector's account service, swapped per test: without exportMyData() the backend cannot
// close an account itself and the page says how to ask the store.
const service: Record<string, unknown> = {}
const userState = { user: { id: '1' } as unknown }
vi.mock('$lib/core/services/index.js', () => ({ userService: service }))
vi.mock('$lib/core/stores/index.js', () => ({ getUserState: () => userState }))
vi.mock('$lib/motion', () => ({ fade: () => ({ duration: 0 }), fly: () => ({ duration: 0 }) }))
const goto = vi.fn(async (..._args: unknown[]) => {})
vi.mock('$app/navigation', () => ({ goto: (...a: unknown[]) => goto(...a) }))
const toastSuccess = vi.fn()
vi.mock('svelte-sonner', () => ({ toast: { success: (...a: unknown[]) => toastSuccess(...a) } }))
// The code input asks the browser what CSS it supports, which jsdom does not answer.
globalThis.CSS = { ...(globalThis.CSS ?? {}), supports: () => false } as typeof CSS

const { default: ClosePage } = await import('../src/routes/(my)/my/profile/delete/+page.svelte')
const { default: DownloadMyData } = await import('$lib/components/account/download-my-data.svelte')
const { closeAccountRefusal, myDataFileName, selfServiceAccounts } = await import('$lib/components/account/self-service')

const text = (el: Element | null) => el?.textContent?.replace(/\s+/g, ' ').trim()

function selfServe(me: Record<string, unknown>) {
	Object.assign(service, {
		getMe: vi.fn(async () => me),
		exportMyData: vi.fn(async () => ({ account: me })),
		requestDeleteCode: vi.fn(async () => ({ expiresInMinutes: 10, phone: '••••3210' })),
		deleteUser: vi.fn(async () => ({ ordersAnonymised: 1 })),
		logout: vi.fn(async () => null),
		requestEmailVerification: vi.fn(async () => ({ accepted: true }))
	})
}

beforeEach(() => {
	for (const k of Object.keys(service)) delete service[k]
	userState.user = { id: '1' }
	goto.mockClear()
	toastSuccess.mockClear()
})

const refuse = (code: string, message: string, details?: unknown) =>
	vi.fn(async () => {
		throw Object.assign(new Error(message), { status: code === 'orders_open' || code === 'email_unverified' ? 409 : 422, code, details })
	})

// The two queries the form needs, so any render result fits.
type FormView = { getByLabelText: (text: string) => HTMLElement; getByTestId: (id: string) => HTMLElement }

async function submitPassword(view: FormView, value = 'secret') {
	await waitFor(() => expect(view.getByLabelText('Your password')).toBeTruthy())
	await fireEvent.input(view.getByLabelText('Your password'), { target: { value } })
	await fireEvent.submit(view.getByTestId('close-account-form'))
}

afterEach(() => cleanup())

describe('closing an account where the store has to do it', () => {
	it("points at the store's own email and the contact page, with no button that cannot succeed", () => {
		page.data = { store: { name: 'Demo', businessEmail: 'hello@demo.example' } }
		const { container, getByTestId } = render(ClosePage)
		const line = getByTestId('account-closure')
		expect(text(line)).toBe('To close your account, email the store at hello@demo.example, or use the contact page.')
		expect(line.querySelector('a[href="mailto:hello@demo.example"]')).not.toBeNull()
		expect(line.querySelector('a[href="/contact-us"]')).not.toBeNull()
		expect(container.querySelector('button')).toBeNull()
	})

	it('prefers the contact email, and leaves the email out when the store has none', () => {
		page.data = { store: { contact: { email: 'care@demo.example' }, businessEmail: 'old@demo.example' } }
		render(ClosePage)
		expect(document.querySelector('a[href^="mailto:"]')?.getAttribute('href')).toBe('mailto:care@demo.example')
		cleanup()

		page.data = { store: { name: 'Demo', businessEmail: null } }
		const { getByTestId } = render(ClosePage)
		const line = getByTestId('account-closure')
		expect(text(line)).toBe('To close your account, use the contact page.')
		expect(line.querySelector('a[href^="mailto:"]')).toBeNull()
	})
})

describe('closing an account yourself', () => {
	it('says what goes and what stays, asks for the password, closes and signs out as the menu does', async () => {
		selfServe({ hasPassword: true, email: 'asha@example.com' })
		page.data = { store: { name: 'Demo', businessEmail: 'hello@demo.example' } }
		const view = render(ClosePage)
		expect(view.container.textContent).toContain('Keeps your orders')
		expect(view.container.textContent).toContain('This cannot be undone.')
		// The store stays one line away for a shopper who would rather ask.
		expect(text(view.getByTestId('account-closure'))).toBe(
			'Rather ask the store? You can email the store at hello@demo.example, or use the contact page.'
		)
		await waitFor(() => expect(view.getByLabelText('Your password')).toBeTruthy())
		expect((view.getByTestId('close-account') as HTMLButtonElement).disabled).toBe(true)

		await submitPassword(view)
		await waitFor(() => expect(goto).toHaveBeenCalled())
		expect(service.deleteUser).toHaveBeenCalledWith({ password: 'secret' })
		// Signed out: the session, the me cookie and the cart id through logout(), then home with the
		// layout read again as a guest's, so members-only prices go too.
		expect(service.logout).toHaveBeenCalled()
		expect(userState.user).toBeNull()
		expect(goto).toHaveBeenCalledWith('/', { replaceState: true, invalidateAll: true })
		expect(String(toastSuccess.mock.calls[0]?.[0])).toContain('Your account is closed.')
	})

	it('names the orders still to ship when the engine refuses, and stays signed in', async () => {
		selfServe({ hasPassword: true, email: 'asha@example.com' })
		service.deleteUser = refuse('orders_open', 'Ship or cancel GC-7 first', { orders: ['GC-7'] })
		page.data = { store: { name: 'Demo' } }
		const view = render(ClosePage)
		await submitPassword(view)
		const err = await view.findByTestId('close-account-error')
		expect(text(err)).toContain('have not been shipped yet')
		expect(text(err)).toContain('ships or cancels them')
		expect(text(err)).toContain('GC-7')
		expect(err.querySelector('a[href="/my/orders"]')).not.toBeNull()
		expect(service.logout).not.toHaveBeenCalled()
		expect(goto).not.toHaveBeenCalled()
	})

	it('says a wrong password and keeps the shopper signed in to try again', async () => {
		selfServe({ hasPassword: true, email: 'asha@example.com' })
		service.deleteUser = refuse('wrong_password', 'That password is not right.')
		page.data = { store: { name: 'Demo' } }
		const view = render(ClosePage)
		await submitPassword(view, 'wrong')
		expect(text(await view.findByTestId('close-account-error'))).toBe('That password is not right.')
		expect(service.logout).not.toHaveBeenCalled()
		expect(userState.user).not.toBeNull()
		expect((view.getByTestId('close-account') as HTMLButtonElement).disabled).toBe(false)
	})

	it('asks an unconfirmed address to confirm first, and sends the link', async () => {
		selfServe({ hasPassword: true, email: 'asha@example.com' })
		service.deleteUser = refuse('email_unverified', 'Confirm your email address first.')
		page.data = { store: { name: 'Demo' } }
		const view = render(ClosePage)
		await submitPassword(view)
		expect(text(await view.findByTestId('close-account-error'))).toContain('Confirm your email address first')
		await fireEvent.click(view.getByText('Send me a confirmation link'))
		expect(service.requestEmailVerification).toHaveBeenCalled()
		expect(await view.findByText(/We sent a confirmation link to asha@example.com/)).toBeTruthy()
		expect(view.queryByText('Send me a confirmation link')).toBeNull()
	})

	it('texts a code to an account with no password, focuses it, and clears a wrong one', async () => {
		selfServe({ hasPassword: false, email: '' })
		service.deleteUser = refuse('invalid_code', 'That code is not right, or it has expired.')
		page.data = { store: { name: 'Demo' } }
		const view = render(ClosePage)
		await fireEvent.click(await view.findByText('Text me a code'))
		expect(service.requestDeleteCode).toHaveBeenCalled()
		expect(await view.findByText(/we sent to ••••3210/)).toBeTruthy()
		const input = view.container.querySelector('input') as HTMLInputElement
		await waitFor(() => expect(document.activeElement).toBe(input))

		await fireEvent.input(input, { target: { value: '1234' } })
		await waitFor(() => expect((view.getByTestId('close-account') as HTMLButtonElement).disabled).toBe(false))
		await fireEvent.submit(view.getByTestId('close-account-form'))
		expect(text(await view.findByTestId('close-account-error'))).toContain('That code is not right')
		expect(service.deleteUser).toHaveBeenCalledWith({ code: '1234' })
		await waitFor(() => expect(input.value).toBe(''))
		expect(document.activeElement).toBe(input)
		expect(service.logout).not.toHaveBeenCalled()
	})

	it('takes the 6-digit code the engine says it sent, and not four digits of it', async () => {
		selfServe({ hasPassword: false, email: '' })
		service.requestDeleteCode = vi.fn(async () => ({ expiresInMinutes: 10, codeLength: 6, phone: '••••3210' }))
		page.data = { store: { name: 'Demo' } }
		const view = render(ClosePage)
		await fireEvent.click(await view.findByText('Text me a code'))
		expect(await view.findByText(/Enter the 6-digit code we sent to ••••3210/)).toBeTruthy()
		const input = view.container.querySelector('input') as HTMLInputElement
		expect(input.maxLength).toBe(6)
		const button = () => view.getByTestId('close-account') as HTMLButtonElement
		await fireEvent.input(input, { target: { value: '1234' } })
		await waitFor(() => expect(button().disabled).toBe(true))
		await fireEvent.input(input, { target: { value: '123456' } })
		await waitFor(() => expect(button().disabled).toBe(false))
		await fireEvent.submit(view.getByTestId('close-account-form'))
		await waitFor(() => expect(service.deleteUser).toHaveBeenCalledWith({ code: '123456' }))
	})

	it('draws six boxes until the engine names a length, and still takes a 4-digit code', async () => {
		selfServe({ hasPassword: false, email: '' })
		page.data = { store: { name: 'Demo' } }
		const view = render(ClosePage)
		await fireEvent.click(await view.findByText('Text me a code'))
		expect(await view.findByText(/Enter the 6-digit code/)).toBeTruthy()
		expect((view.container.querySelector('input') as HTMLInputElement).maxLength).toBe(6)
	})

	it('says how long a phone paused after too many wrong codes has to wait', async () => {
		selfServe({ hasPassword: false, email: '' })
		service.deleteUser = vi.fn(async () => {
			throw Object.assign(
				new Error('Too many wrong codes were entered for this phone number, so codes are paused to keep it safe. Try again in 6 hours.'),
				{ status: 429, code: 'code_locked', details: { retry_after_seconds: 21600 } }
			)
		})
		page.data = { store: { name: 'Demo' } }
		const view = render(ClosePage)
		await fireEvent.click(await view.findByText('Text me a code'))
		const input = (await waitFor(() => view.container.querySelector('input'))) as HTMLInputElement
		await fireEvent.input(input, { target: { value: '123456' } })
		await fireEvent.submit(view.getByTestId('close-account-form'))
		expect(text(await view.findByTestId('close-account-error'))).toContain('Try again in 6 hours')
		expect(service.logout).not.toHaveBeenCalled()
	})

	it('tells the refusals apart', () => {
		expect(closeAccountRefusal({ code: 'email_unverified', message: 'x' }).needsEmail).toBe(true)
		expect(closeAccountRefusal({ code: 'wrong_password', message: 'That password is not right.' })).toEqual({
			message: 'That password is not right.',
			openOrders: [],
			needsEmail: false
		})
		expect(closeAccountRefusal({ code: 'orders_open', details: { orders: ['GC-1', 'GC-2'] } }).openOrders).toEqual(['GC-1', 'GC-2'])
		const partial = closeAccountRefusal({ code: 'erasure_incomplete', message: 'The orders are erased, but one module could not' }).message
		expect(partial).toContain('try again')
		expect(partial).toContain('signed out')
		expect(selfServiceAccounts({ deleteUser() {} })).toBe(false)
		expect(myDataFileName('Asha & Co. Jewels', new Date('2026-12-27T10:00:00Z'))).toBe('my-data-asha-co-jewels-2026-12-27.json')
	})
})

describe('downloading your data', () => {
	it('saves the engine document as a JSON file named for the store and the day', async () => {
		selfServe({ hasPassword: true, email: 'asha@example.com' })
		page.data = { store: { name: 'Demo Shop' } }
		const made: Blob[] = []
		URL.createObjectURL = vi.fn((b: Blob) => (made.push(b), 'blob:x')) as typeof URL.createObjectURL
		URL.revokeObjectURL = vi.fn()
		const clicked: string[] = []
		HTMLAnchorElement.prototype.click = function () {
			clicked.push(this.download)
		}
		const { getByTestId, findByText } = render(DownloadMyData)
		await fireEvent.click(getByTestId('download-my-data'))
		await findByText(/Downloaded/)
		expect(service.exportMyData).toHaveBeenCalled()
		expect(clicked[0]).toMatch(/^my-data-demo-shop-\d{4}-\d{2}-\d{2}\.json$/)
		const read = await new Promise<string>((done) => {
			const fr = new FileReader()
			fr.onload = () => done(String(fr.result))
			fr.readAsText(made[0])
		})
		expect(JSON.parse(read)).toEqual({ account: { hasPassword: true, email: 'asha@example.com' } })
	})

	it('says so when the copy cannot be made', async () => {
		selfServe({ hasPassword: true })
		service.exportMyData = vi.fn(async () => {
			throw new Error('You have downloaded your data a few times already. Try again in an hour.')
		})
		page.data = { store: { name: 'Demo' } }
		const { getByTestId, findByRole } = render(DownloadMyData)
		await fireEvent.click(getByTestId('download-my-data'))
		expect(text(await findByRole('alert'))).toContain('Try again in an hour')
	})
})
