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
		requestEmailVerification: vi.fn(async () => ({ accepted: true }))
	})
}

beforeEach(() => {
	for (const k of Object.keys(service)) delete service[k]
	userState.user = { id: '1' }
})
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
	it('says what goes and what stays, asks for the password, and closes', async () => {
		selfServe({ hasPassword: true, email: 'asha@example.com' })
		page.data = { store: { name: 'Demo', businessEmail: 'hello@demo.example' } }
		const { getByTestId, getByLabelText, findByTestId, container } = render(ClosePage)
		expect(container.textContent).toContain('Keeps your orders')
		expect(container.textContent).toContain('This cannot be undone.')
		// The store stays one line away for a shopper who would rather ask.
		expect(text(getByTestId('account-closure'))).toBe('Rather ask the store? You can email the store at hello@demo.example, or use the contact page.')
		const close = getByTestId('close-account') as HTMLButtonElement
		await waitFor(() => expect(getByLabelText('Your password')).toBeTruthy())
		expect(close.disabled).toBe(true)

		await fireEvent.input(getByLabelText('Your password'), { target: { value: 'secret' } })
		await fireEvent.submit(getByTestId('close-account-form'))
		await findByTestId('account-closed')
		expect(service.deleteUser).toHaveBeenCalledWith({ password: 'secret' })
		expect(userState.user).toBeNull()
	})

	it('names the orders still to ship when the engine refuses', async () => {
		selfServe({ hasPassword: true, email: 'asha@example.com' })
		service.deleteUser = vi.fn(async () => {
			throw Object.assign(new Error('Ship or cancel GC-7 first'), { status: 409, code: 'orders_open', details: { orders: ['GC-7'] } })
		})
		page.data = { store: { name: 'Demo' } }
		const { getByTestId, getByLabelText, findByTestId } = render(ClosePage)
		await waitFor(() => expect(getByLabelText('Your password')).toBeTruthy())
		await fireEvent.input(getByLabelText('Your password'), { target: { value: 'secret' } })
		await fireEvent.submit(getByTestId('close-account-form'))
		const err = await findByTestId('close-account-error')
		expect(text(err)).toContain('still on their way')
		expect(text(err)).toContain('GC-7')
		expect(userState.user).not.toBeNull()
	})

	it('texts a code to an account with no password', async () => {
		selfServe({ hasPassword: false, email: '' })
		page.data = { store: { name: 'Demo' } }
		const { findByText } = render(ClosePage)
		await fireEvent.click(await findByText('Text me a code'))
		expect(service.requestDeleteCode).toHaveBeenCalled()
		expect(await findByText(/we sent to ••••3210/)).toBeTruthy()
	})

	it('tells an unconfirmed address apart from other refusals', () => {
		expect(closeAccountRefusal({ code: 'email_unverified', message: 'x' }).needsEmail).toBe(true)
		expect(closeAccountRefusal({ code: 'wrong_password', message: 'That password is not right.' })).toEqual({
			message: 'That password is not right.',
			openOrders: [],
			needsEmail: false
		})
		expect(closeAccountRefusal({ code: 'orders_open', details: { orders: ['GC-1', 'GC-2'] } }).openOrders).toEqual(['GC-1', 'GC-2'])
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
