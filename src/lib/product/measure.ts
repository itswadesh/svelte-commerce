/** The units a quantity is sold by volume in. GoCommerce stores ml and l beside the weights (D592) and
 *  writes a litre "L"; other backends may send a centilitre. */
const VOLUME_UNITS = new Set(['ml', 'cl', 'l', 'ltr', 'litre', 'liter'])

/** What the specifications row calls a product's measure: "Volume" for a bottle of oil sold as 500 ml,
 *  "Weight" for everything else. "Weight 500 ml" read as though the store had mixed the two up. */
export const measureLabel = (unit: unknown) =>
	VOLUME_UNITS.has(
		String(unit ?? '')
			.trim()
			.toLowerCase()
	)
		? 'Volume'
		: 'Weight'
