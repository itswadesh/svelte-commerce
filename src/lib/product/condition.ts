// What state a product is sold in (GoCommerce D437): refurbished or used, and new when the store
// set nothing, which is every product until someone picks otherwise.
export type Condition = 'new' | 'refurbished' | 'used'

export function conditionOf(product: { metadata?: Record<string, unknown> | null } | null | undefined): Condition {
	const c = product?.metadata?.condition
	return c === 'refurbished' || c === 'used' ? c : 'new'
}

/** The label the product page shows; new shows none. */
export const CONDITION_LABEL: Record<Condition, string | null> = { new: null, refurbished: 'Refurbished', used: 'Used' }

/** schema.org's itemCondition for each. */
export const CONDITION_SCHEMA: Record<Condition, string> = {
	new: 'https://schema.org/NewCondition',
	refurbished: 'https://schema.org/RefurbishedCondition',
	used: 'https://schema.org/UsedCondition'
}
