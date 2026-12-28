import { describe, expect, it } from 'vitest'
import { appendUnique } from './append-unique'

const p = (...ids: (string | number)[]) => ids.map((id) => ({ id }))

describe('appendUnique', () => {
	it('drops products a shifted page repeats and keeps the order', () => {
		expect(appendUnique(p('a', 'b', 'c'), p('c', 'd', 'e')).map((x) => x.id)).toEqual(['a', 'b', 'c', 'd', 'e'])
	})
	it('returns the list unchanged for an empty or missing page', () => {
		const list = p('a', 'b')
		expect(appendUnique(list, [])).toBe(list)
		expect(appendUnique(list, undefined)).toBe(list)
	})
	it('adds nothing when the whole page is repeats', () => {
		const list = p('a', 'b')
		expect(appendUnique(list, p('b', 'a'))).toBe(list)
	})
	it('drops repeats inside the incoming page itself', () => {
		expect(appendUnique(p('a'), p('b', 'b')).map((x) => x.id)).toEqual(['a', 'b'])
	})
	it('keeps incoming order and existing order', () => {
		expect(appendUnique(p(3, 1), p(2, 1, 0)).map((x) => x.id)).toEqual([3, 1, 2, 0])
	})
	it('keeps products with no id', () => {
		expect(appendUnique([{ id: 'a' }], [{}, { id: 'a' }]).length).toBe(2)
	})
})
