import { describe, expect, it } from 'vitest'
import { loadSkippedAddressBook, type AddressBook } from '../src/lib/saved-addresses'

function book(isLoggedIn = false) {
	const pages: number[] = []
	const b: AddressBook = { isLoggedIn, phone: '', paginateAddress: async (p) => void pages.push(p) }
	return { b, pages }
}

describe('a signed-in shopper’s saved addresses at checkout', () => {
	it('loads the book for a shopper signed in by phone, who has no email', async () => {
		const { b, pages } = book()
		expect(await loadSkippedAddressBook(b, { userId: '42', email: '', phone: '+919800000000' })).toBe(true)
		expect(pages).toEqual([1])
		expect(b.isLoggedIn).toBe(true)
		expect(b.phone).toBe('+919800000000')
	})

	it('leaves a shopper with an email to the core, which already loaded theirs', async () => {
		const { b, pages } = book()
		expect(await loadSkippedAddressBook(b, { userId: '42', email: 'a@b.in' })).toBe(false)
		expect(pages).toEqual([])
	})

	it('does nothing for a guest, or once the book is loaded', async () => {
		const guest = book()
		expect(await loadSkippedAddressBook(guest.b, null)).toBe(false)
		expect(await loadSkippedAddressBook(guest.b, { email: '' })).toBe(false)
		const loaded = book(true)
		expect(await loadSkippedAddressBook(loaded.b, { userId: '42', phone: '1' })).toBe(false)
		expect(guest.pages.concat(loaded.pages)).toEqual([])
	})
})

describe('an address book list never shows an entry twice', () => {
	it('keeps the first of each id, and entries with no id yet', async () => {
		const { uniqueById } = await import('../src/lib/saved-addresses')
		expect(uniqueById([{ id: 2, a: 1 }, { id: 3 }, { id: 2, a: 2 }, { a: 'new' } as any]).map((x: any) => x.id ?? 'new')).toEqual([2, 3, 'new'])
		expect(uniqueById(null)).toEqual([])
	})
})
