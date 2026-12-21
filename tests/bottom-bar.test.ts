import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/svelte'
import { readFileSync } from 'node:fs'
import BottomNav from '../src/lib/components/nav/bottom-nav.svelte'
import { accountInBottomBar, themeOptions } from '../src/lib/composer/theme-options'

// The store's bar of buttons along the bottom on phones (GoCommerce D396, D429).

vi.mock('$app/state', () => ({ page: { data: {}, url: new URL('http://shop.test/') } }))

const threeButtons = { mobile_bottom_bar: true, mobile_bar_1: 'home', mobile_bar_2: 'categories', mobile_bar_3: 'account', mobile_bar_4: 'none' }

describe('the bottom bar', () => {
	it('is off, and leaves the header’s account icon alone, until the store turns it on', () => {
		const o = themeOptions({})
		expect(o.mobile_bottom_bar).toBe(false)
		expect(accountInBottomBar(o)).toBe(false)
		// Buttons chosen with the switch off change nothing.
		expect(accountInBottomBar(themeOptions({ ...threeButtons, mobile_bottom_bar: false }))).toBe(false)
	})

	it('shows Home, Categories and Account, each with a label, the current page marked', () => {
		render(BottomNav, { props: { options: themeOptions(threeButtons) } })
		const links = screen.getAllByRole('link')
		expect(links.map((a) => a.getAttribute('href'))).toEqual(['/', '/categories', '/my'])
		expect(links.map((a) => a.textContent?.trim())).toEqual(['Home', 'Categories', 'Account'])
		expect(links.map((a) => a.getAttribute('aria-current'))).toEqual(['page', null, null])
		expect(links.every((a) => a.querySelector('svg'))).toBe(true)
	})

	it('takes the header’s account icon off phones only while it carries Account', () => {
		expect(accountInBottomBar(themeOptions(threeButtons))).toBe(true)
		expect(accountInBottomBar(themeOptions({ ...threeButtons, mobile_bar_3: 'cart' }))).toBe(false)
		// Every theme's header hides it below md only, so tablets and computers keep it.
		const nav = readFileSync('src/lib/components/nav/nav.svelte', 'utf8')
		expect(nav).toMatch(/accountOnBar \? 'max-md:hidden' : ''\}" data-testid="header-account"/)
		for (const theme of ['lime/LimeNav', 'noor/NoorNav']) {
			expect(readFileSync(`src/lib/theme/${theme}.svelte`, 'utf8')).toMatch(/account flex items-center \{accountOnBar \? 'max-md:hidden' : ''\}/)
		}
	})

	it('clears the phone’s home indicator, with a reduced-motion path', () => {
		// Never edge to edge: viewport-fit=cover made the store's Android app draw the page under the
		// status bar (Capacitor 8 passes the insets through only when the page asks for cover).
		expect(readFileSync('src/app.html', 'utf8')).not.toMatch(/viewport-fit/)
		const layout = readFileSync('src/routes/(www)/+layout.svelte', 'utf8')
		expect(layout).toMatch(/\{#if showBottomBar\}\s*\{@html BOTTOM_BAR_SPACE\}/)
		expect(layout).toMatch(/BOTTOM_BAR_SPACE =\s*'<style>[^']*--bottom-bar-space/)
		expect(layout).not.toMatch(/viewport-fit=cover/)
		const src = readFileSync('src/lib/components/nav/bottom-nav.svelte', 'utf8')
		expect(src).toMatch(/md:hidden/)
		expect(src).toMatch(/env\(safe-area-inset-bottom/)
		expect(src).toMatch(/prefers-reduced-motion: reduce/)
	})
})
