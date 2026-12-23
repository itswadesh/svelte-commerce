// The store's policy values, in one place. The default theme's announcement bar, hero note, marquee
// and assurance tiles, and the product page's MerchantReturnPolicy schema, all read from here. The
// CMS policy pages (/refund-policy, /shipping-policy) are edited in the store admin and must state
// the same values.

/** Days from delivery to request a return. */
export const RETURN_WINDOW_DAYS = 7

// How a return is made and who pays for it, for the product page's MerchantReturnPolicy schema.
// null says nothing: the schema carries returnMethod / returnFees only once the store's policy page
// really states them (and the engine records them), so these ship dark. Never fill one to quiet a
// Search Console warning; both are optional there.
//   RETURN_METHOD: 'mail' (customer posts it back), 'store' (returned in a shop) or 'kiosk'
//   RETURN_FEES:   'free' (we pay the return carriage) or 'customer' (the customer pays it)
export const RETURN_METHOD: 'mail' | 'store' | 'kiosk' | null = null
export const RETURN_FEES: 'free' | 'customer' | null = null
