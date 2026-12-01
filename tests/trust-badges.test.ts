import { describe, expect, it } from 'vitest'
import { storeTrustBadges } from '$lib/core/components/plugins/trust-badges'

describe('storeTrustBadges', () => {
	it('is the store’s own lines when its plugin is on', () => {
		expect(storeTrustBadges({ active: true, badges: ['100% SECURE PAYMENTS', ' EASY REPLACEMENT ', '', 'QUALITY ASSURANCE'] })).toEqual([
			'100% SECURE PAYMENTS',
			'EASY REPLACEMENT',
			'QUALITY ASSURANCE'
		])
	})

	it('leaves checkout its defaults when the plugin is off, empty or missing', () => {
		for (const plugin of [undefined, null, { active: false, badges: ['X'] }, { active: true, badges: [] }, { active: true, badges: ['  '] }, { active: true }]) {
			expect(storeTrustBadges(plugin)).toBeNull()
		}
	})
})
