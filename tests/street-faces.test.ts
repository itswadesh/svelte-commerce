import { describe, expect, it } from 'vitest'
import { withStreetFaces } from '../src/lib/theme/default/street-faces'

describe('the default theme faces', () => {
	const plain = { name: 'default', layout: null }

	it('fills the fonts a default-theme store left unset with Montserrat', () => {
		expect(withStreetFaces({ accent: '#111111' }, plain)).toEqual({ accent: '#111111', heading_font: 'montserrat', body_font: 'montserrat' })
	})

	it('keeps a font the store picked', () => {
		expect(withStreetFaces({ heading_font: 'poppins' }, plain)).toEqual({ heading_font: 'poppins', body_font: 'montserrat' })
		const both = { heading_font: 'lato', body_font: 'inter' }
		expect(withStreetFaces(both, plain)).toBe(both)
	})

	it('leaves premium layouts, other themes and stores with no theme settings alone', () => {
		const s = { accent: '#111111' }
		expect(withStreetFaces(s, { name: 'default', layout: 'runway' })).toBe(s)
		expect(withStreetFaces(s, { name: 'garden-bazaar' })).toBe(s)
		expect(withStreetFaces(null, plain)).toBeNull()
	})
})
