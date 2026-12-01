/**
 * kitcommerce-core's checkout loads a signed-in shopper's address book only
 * when the account has an email (AddressModule.mount). A shopper who signed in
 * with a mobile number has none, so checkout never offered their saved
 * addresses: they typed the whole address on every order, and each order
 * saved it again as a new entry (Meatzi, 1 Dec 2026). This loads the book for
 * any signed-in shopper the core skipped, so the step offers and picks it.
 *
 * ponytail: patched here rather than in kitcommerce-core, whose fix needs its
 * own release; drop this once its mount() tests userId instead of email.
 */
type User = { userId?: unknown; email?: string | null; phone?: string | null } | null | undefined

export interface AddressBook {
	isLoggedIn: boolean
	phone: string
	paginateAddress: (page: number) => Promise<unknown>
}

export async function loadSkippedAddressBook(book: AddressBook, user: User): Promise<boolean> {
	if (!user?.userId || user.email || book.isLoggedIn) return false
	book.isLoggedIn = true
	book.phone = user.phone ?? ''
	await book.paginateAddress(1)
	return true
}
