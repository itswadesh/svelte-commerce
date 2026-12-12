// Grouped by hand rather than with Intl.NumberFormat: the first Intl.NumberFormat a page builds loads
// the browser's number-formatting data, and on a throttled phone that was ~70 ms of the home page's
// one long start-up task (hydration formats every price on screen). The amounts here are only ever
// core's own `1234.50` or `1234`, so grouping the digits is all Intl was doing.
const group = (digits: string, indian: boolean) => {
	// Rupees go 1,29,999 (threes, then twos); every other currency 129,999.
	let head = digits.slice(0, -3)
	const tail = [digits.slice(-3)]
	const size = indian ? 2 : 3
	while (head) {
		tail.unshift(head.slice(-size))
		head = head.slice(0, -size)
	}
	return tail.join(',')
}

/**
 * A price as the kitcommerce-core formatter writes it (`₹2799.00`, `$12.00 AUD`, `¥1200 JPY`), with
 * the amount grouped the way the currency's shoppers read it and no `.00` on a whole amount:
 * `₹2,799`, `₹1,29,999`, `₹499.50`. The symbol and any currency code stay as core placed them. Text
 * that does not carry the amount the way core writes it comes back unchanged.
 */
export function shopperPrice(text: string, price: unknown, currencyCode?: string): string {
	if (typeof text !== 'string' || typeof price !== 'number' || !Number.isFinite(price)) return text
	const written = [price.toFixed(2), Math.round(price).toString()].find((amount) => text.includes(amount))
	const parts = written?.match(/^(-?)(\d+)(?:\.(\d\d))?$/)
	if (!written || !parts) return text
	const [, sign, whole, cents] = parts
	const grouped = sign + group(whole, currencyCode?.toUpperCase() === 'INR') + (cents && cents !== '00' ? '.' + cents : '')
	return text.replace(written, grouped)
}
