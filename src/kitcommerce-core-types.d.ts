/**
 * @misiki/kitcommerce-core's composable declarations import their domain types from
 * `../services/index.js`, but that barrel only exports the (loosely typed) service singletons.
 * The imports therefore resolve to nothing, `skipLibCheck` hides it, and `CartExtended` ends up
 * with none of `Cart`'s fields: `cart.discountAmount`, `item.qty` and the like all fail to
 * type-check. Declaring the missing names on that module gives them their real definitions.
 *
 * The engine's cart lines also carry a list price (`mrp`), and a variant's options may name their
 * option (`option.title`); the connector's types leave both out, so they are added here, once.
 */
declare module '@misiki/kitcommerce-core/services' {
	type Address = import('@misiki/litekart-connector').Address
	type Cart = import('@misiki/litekart-connector').Cart
	type CartLineItem = import('@misiki/litekart-connector').CartLineItem & { mrp?: number }
	type Variant = Omit<import('@misiki/litekart-connector').Variant, 'options'> & {
		options: (import('@misiki/litekart-connector').Variant['options'][number] & { option?: { title?: string } })[]
	}
}
export {}
