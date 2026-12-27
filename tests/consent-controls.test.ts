import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/svelte'
import { tick } from 'svelte'
import { page } from '$app/state'

const showAuthModal = vi.fn()
vi.mock('@misiki/kitcommerce-core/components', () => ({ showAuthModal: (...args: unknown[]) => showAuthModal(...args) }))
vi.mock('$lib/core/utils/index.js', () => ({ cn: (...classes: unknown[]) => classes.filter(Boolean).join(' ') }))
vi.mock('$lib/core/services/index.js', () => ({ pageService: {} }))
// jsdom has no Web Animations.
vi.mock('$lib/motion', () => ({ fade: () => ({ duration: 0 }), fly: () => ({ duration: 0 }) }))

const { default: AuthButton, authEmail } = await import('$lib/components/auth/auth-button.svelte')
const { default: CookieSettingsLink } = await import('$lib/components/common/cookie-settings-link.svelte')
const { default: ConsentBanner } = await import('$lib/components/common/consent-banner.svelte')

const GOOGLE = { googleTagManager: { active: true, tags: ['G-ABC123XYZ'] } }

beforeEach(() => {
	localStorage.clear()
	page.data = {}
	showAuthModal.mockClear()
})

describe('the sign-in screens', () => {
	it('hand the typed address to the next screen in memory, never in the URL', async () => {
		render(AuthButton, { type: 'forgot-password', extraqueries: { email: 'asha@example.com', redirect: '/cart' } })
		await fireEvent.click(screen.getByRole('button'))
		expect(showAuthModal).toHaveBeenCalledWith('forgot-password', { redirect: '/cart' })
		expect(authEmail.value).toBe('asha@example.com')
	})
})

describe('Cookie settings', () => {
	it('is offered only on a store that loads a tag or Klaviyo', () => {
		page.data = { store: { plugins: { googleTagManager: { active: false } } } }
		const { unmount } = render(CookieSettingsLink)
		expect(screen.queryByRole('button', { name: 'Cookie settings' })).toBeNull()
		unmount()

		page.data = { store: { plugins: GOOGLE } }
		const google = render(CookieSettingsLink)
		expect(screen.getByRole('button', { name: 'Cookie settings' })).toBeInTheDocument()
		google.unmount()

		page.data = { store: { plugins: { klaviyo: { active: true, publicKey: 'AbC123' } } } }
		render(CookieSettingsLink)
		expect(screen.getByRole('button', { name: 'Cookie settings' })).toBeInTheDocument()
	})

	it('asks a first-time visitor of a Klaviyo-only store, with both answers side by side', async () => {
		page.data = { store: { plugins: { klaviyo: { active: true, publicKey: 'AbC123' } } } }
		render(ConsentBanner)
		window.dispatchEvent(new Event('pointerdown'))
		await tick()
		expect(screen.getByRole('region', { name: 'Cookie consent' })).toBeInTheDocument()
		const no = screen.getByRole('button', { name: 'Required only' })
		const yes = screen.getByRole('button', { name: 'Accept all' })
		// Equal weight: the same look for saying no as for saying yes.
		expect(no.className).toBe(yes.className)
	})

	it('lets the shopper choose per kind, necessary always on', async () => {
		page.data = { store: { plugins: GOOGLE } }
		render(ConsentBanner)
		window.dispatchEvent(new Event('pointerdown'))
		await tick()
		await fireEvent.click(screen.getByRole('button', { name: 'Choose what to allow' }))
		await tick()
		const necessary = screen.getByRole('switch', { name: 'Necessary' })
		expect(necessary).toBeDisabled()
		expect(necessary).toHaveAttribute('aria-checked', 'true')
		const analytics = screen.getByRole('switch', { name: /Analytics/ })
		const marketing = screen.getByRole('switch', { name: /Marketing/ })
		expect(analytics).toHaveAttribute('aria-checked', 'false')
		expect(marketing).toHaveAttribute('aria-checked', 'false')
		expect(document.activeElement).toBe(analytics)

		await fireEvent.click(analytics)
		const chose = vi.fn()
		window.addEventListener('consentchange', (e) => chose((e as CustomEvent).detail), { once: true })
		await fireEvent.click(screen.getByRole('button', { name: 'Save my choice' }))
		expect(chose).toHaveBeenCalledWith({ ad_storage: 'denied', analytics_storage: 'granted' })
		expect(JSON.parse(localStorage.getItem('user_consent')!)).toEqual({ ad_storage: 'denied', analytics_storage: 'granted' })
	})

	it('reopened, shows the standing choice so it can be taken back', async () => {
		page.data = { store: { plugins: GOOGLE } }
		localStorage.setItem('user_consent', JSON.stringify({ ad_storage: 'granted', analytics_storage: 'denied' }))
		render(ConsentBanner)
		render(CookieSettingsLink)
		await fireEvent.click(screen.getByRole('button', { name: 'Cookie settings' }))
		await tick()
		await fireEvent.click(screen.getByRole('button', { name: 'Choose what to allow' }))
		await tick()
		expect(screen.getByRole('switch', { name: /Marketing/ })).toHaveAttribute('aria-checked', 'true')
		expect(screen.getByRole('switch', { name: /Analytics/ })).toHaveAttribute('aria-checked', 'false')
	})

	it('opens the banner again for a shopper who already chose, and a new choice is passed on', async () => {
		page.data = { store: { plugins: GOOGLE } }
		localStorage.setItem('user_consent', JSON.stringify({ ad_storage: 'granted', analytics_storage: 'granted' }))
		render(ConsentBanner)
		render(CookieSettingsLink)
		expect(screen.queryByRole('region', { name: 'Cookie consent' })).toBeNull()

		await fireEvent.click(screen.getByRole('button', { name: 'Cookie settings' }))
		await tick()
		const banner = screen.getByRole('region', { name: 'Cookie consent' })
		expect(document.activeElement).toBe(banner)

		const chose = vi.fn()
		window.addEventListener('consentchange', (e) => chose((e as CustomEvent).detail), { once: true })
		await fireEvent.click(screen.getByRole('button', { name: 'Required only' }))
		expect(chose).toHaveBeenCalledWith({ ad_storage: 'denied', analytics_storage: 'denied' })
		expect(JSON.parse(localStorage.getItem('user_consent')!)).toEqual({ ad_storage: 'denied', analytics_storage: 'denied' })
	})
})
