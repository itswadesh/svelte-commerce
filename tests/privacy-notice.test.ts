import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/svelte'
import { page } from '$app/state'
import PrivacyNotice from '$lib/components/common/privacy-notice.svelte'

const read = (el: Element) => el.textContent?.replace(/\s+/g, ' ').trim()

// Notice at collection: every form that takes personal details says what they are for, and links
// the privacy page only when the store has published one.
describe('the privacy notice under a form', () => {
	afterEach(() => cleanup())

	it('links the published privacy page after the sentence', () => {
		page.data = { cmsPages: ['privacy-policy'] }
		const { container } = render(PrivacyNotice, { props: { text: 'We use your details to run your account and orders.' } })
		expect(read(container.querySelector('p')!)).toBe('We use your details to run your account and orders. See our Privacy policy.')
		expect(container.querySelector('a')?.getAttribute('href')).toBe('/privacy-policy')
	})

	it("uses the merchant's own title for the page", () => {
		page.data = { cmsPages: ['privacy'], cmsTitles: { '/privacy-policy': 'Privacy notice' } }
		const { container } = render(PrivacyNotice, { props: { text: 'Get offers and news by email. Unsubscribe any time.', linkLead: '' } })
		expect(read(container.querySelector('p')!)).toBe('Get offers and news by email. Unsubscribe any time. Privacy notice.')
	})

	it('keeps the sentence and drops the link when the store has no privacy page', () => {
		page.data = { cmsPages: ['terms-and-conditions'] }
		const { container } = render(PrivacyNotice, { props: { text: 'We use your details to run your account and orders.' } })
		expect(read(container.querySelector('p')!)).toBe('We use your details to run your account and orders.')
		expect(container.querySelector('a')).toBeNull()
	})

	it('lets the sign-in modal close itself when the link is followed', async () => {
		page.data = { cmsPages: ['privacy-policy'] }
		const onnavigate = vi.fn()
		const { container } = render(PrivacyNotice, { props: { text: 'x', onnavigate } })
		await fireEvent.click(container.querySelector('a')!)
		expect(onnavigate).toHaveBeenCalledOnce()
	})
})
