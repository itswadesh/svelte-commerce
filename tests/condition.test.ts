import { describe, expect, it } from 'vitest'
import { CONDITION_LABEL, CONDITION_SCHEMA, conditionOf } from '../src/lib/product/condition'

describe('conditionOf (D437)', () => {
	it('reads refurbished and used, and new for anything else', () => {
		expect(conditionOf({ metadata: { condition: 'refurbished' } })).toBe('refurbished')
		expect(conditionOf({ metadata: { condition: 'used' } })).toBe('used')
		for (const metadata of [{}, { condition: 'new' }, { condition: 'Broken' }, null]) expect(conditionOf({ metadata })).toBe('new')
		expect(conditionOf(null)).toBe('new')
	})
	it('labels only what is not new, and names each for schema.org', () => {
		expect(CONDITION_LABEL.new).toBeNull()
		expect(CONDITION_LABEL.used).toBe('Used')
		expect(CONDITION_SCHEMA.refurbished).toBe('https://schema.org/RefurbishedCondition')
	})
})
