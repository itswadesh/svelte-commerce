import { redirect } from '@sveltejs/kit'

// The owner, 30 Nov 2026 (GoCommerce D399, overriding D290's storefront link): no storefront carries a "Report
// this store" link or page. An old shared /report link goes to the home page rather than a 404.
export const load = () => redirect(301, '/')
