/**
 * Whether this store's seller pages (/vendors, /store/[slug]) exist: on GoCommerce, once the
 * store has a seller (the connector's `marketplace` flag); on a Litekart-style marketplace, with
 * isMultiVendor. Not the other way round: isMultiVendor also offers shoppers "Join as a vendor",
 * and a GoCommerce store creates its sellers itself.
 */
export const hasSellers = (store: { plugins?: Record<string, { active?: boolean } | undefined> } | null | undefined): boolean =>
	!!(store?.plugins?.marketplace?.active || store?.plugins?.isMultiVendor?.active)
