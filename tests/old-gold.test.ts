import { describe, expect, it } from 'vitest'
import { fieldOfRefusal, fitWithin, gramsOf, oldGoldErrors, type OldGoldForm } from '../src/lib/old-gold'

const good: OldGoldForm = { metal: 'gold', grams: '12,5', purity: '22K', item_type: 'Chain', name: 'Meena', phone: '98765 43210', email: '', body: '' }

describe('old-gold enquiry (GoCommerce D575)', () => {
	it('takes a phone alone, a comma weight and no message, as the engine does', () => {
		expect(Object.values(oldGoldErrors(good)).filter(Boolean)).toEqual([])
		expect(gramsOf('12,5')).toBe(12.5)
		expect(gramsOf('12 g')).toBeNaN()
	})

	it('names each field the engine would refuse', () => {
		const e = oldGoldErrors({ ...good, metal: 'platinum', grams: '0', item_type: '', name: '', phone: '', email: 'x' })
		expect(e.metal).toMatch(/gold or silver/)
		expect(e.grams).toMatch(/grams/)
		expect(e.item_type).toBeTruthy()
		expect(e.name).toBeTruthy()
		expect(e.email).toMatch(/email address/)
		expect(oldGoldErrors({ ...good, phone: '', email: '' }).phone).toMatch(/phone number or an email/)
	})

	it('shrinks a phone photo to 1600 px a side and leaves a small one alone', () => {
		expect(fitWithin(4000, 3000)).toEqual({ width: 1600, height: 1200 })
		expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 })
	})

	it('puts an engine refusal beside its field', () => {
		expect(fieldOfRefusal('the weight is a number of grams, more than 0 and at most 100000')).toBe('grams')
		expect(fieldOfRefusal('a phone number or an email is needed, so the store can reply')).toBe('phone')
		expect(fieldOfRefusal('the photo must be a JPEG, PNG or WebP picture')).toBe('')
	})
})
