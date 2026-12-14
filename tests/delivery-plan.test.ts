import { describe, expect, it } from 'vitest'
import { isoDay, planErrors, type PlanForm } from '../src/lib/delivery-plan'

const today = new Date(2026, 11, 14)
const good: PlanForm = {
	quantity: 2,
	days: [1, 3, 5],
	start_on: '2026-12-15',
	name: 'Asha',
	email: 'asha@example.com',
	phone: '+91 98765 43210',
	address: '12 MG Road'
}

describe('delivery plan form (GoCommerce D579)', () => {
	it('takes a plan from tomorrow, as the engine does', () => {
		expect(Object.values(planErrors(good, today)).filter(Boolean)).toEqual([])
		expect(isoDay(1, today)).toBe('2026-12-15')
		expect(isoDay(18, today)).toBe('2027-01-01')
	})

	it('refuses today, no days, no email and a wrong quantity', () => {
		const e = planErrors({ ...good, start_on: '2026-12-14', days: [], email: '', quantity: 0 }, today)
		expect(e.start_on).toMatch(/tomorrow/)
		expect(e.days).toBeTruthy()
		expect(e.email).toMatch(/plan link/)
		expect(e.quantity).toBeTruthy()
		expect(planErrors({ ...good, start_on: '2027-07-01' }, today).start_on).toMatch(/six months/)
	})
})
