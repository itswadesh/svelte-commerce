// The merchant-listing parts of a product's JSON-LD: shipping details, the return policy, and the
// offer that carries them. Pure, so the output can be tested without rendering the page. Every
// property is stated only when the store's own settings back it; a missing setting omits the
// property and never gets a default (Google treats these as optional, a false one is worse).

import { RETURN_FEES, RETURN_METHOD, RETURN_WINDOW_DAYS } from '$lib/config/policy'

const METHOD_URL = {
	mail: 'https://schema.org/ReturnByMail',
	store: 'https://schema.org/ReturnInStore',
	kiosk: 'https://schema.org/ReturnAtKiosk'
} as const
const FEES_URL = {
	free: 'https://schema.org/FreeReturn',
	customer: 'https://schema.org/ReturnFeesCustomerResponsibility'
} as const

type Zone = { active?: boolean; countries?: { countryCode?: string }[]; shippingRates?: any[] }

/** The zones that count: active, with an active rate and at least one country. */
export function activeShippingZones(zones: Zone[] | undefined | null): { rate: any; countries: string[] }[] {
	return (zones || []).flatMap((zone) => {
		const rate = zone?.active ? zone.shippingRates?.find((r) => r?.active) : null
		const countries = (zone?.countries || []).map((c) => c?.countryCode).filter(Boolean) as string[]
		return rate && countries.length ? [{ rate, countries }] : []
	})
}

export function shippingDetailsOf(zones: { rate: any; countries: string[] }[], currency: string | undefined) {
	return zones.map(({ rate, countries }) => ({
		'@type': 'OfferShippingDetails',
		shippingDestination: countries.map((addressCountry) => ({ '@type': 'DefinedRegion', addressCountry })),
		// Only a rate that does not depend on the cart (its weight, its value, a free-shipping
		// threshold) can be stated for one product; any other rate is left out.
		...(!Number(rate.ratePerWeight) && !Number(rate.ratePerPrice) && !Number(rate.freeShippingThreshold)
			? { shippingRate: { '@type': 'MonetaryAmount', value: Number(rate.baseRate || 0) + Number(rate.handlingFee || 0), currency } }
			: {}),
		// The rate carries its transit estimate; the store records no handling time, so none is stated.
		...(rate.estimatedMinDays != null && rate.estimatedMaxDays != null
			? {
					deliveryTime: {
						'@type': 'ShippingDeliveryTime',
						transitTime: {
							'@type': 'QuantitativeValue',
							minValue: Number(rate.estimatedMinDays),
							maxValue: Number(rate.estimatedMaxDays),
							unitCode: 'DAY'
						}
					}
				}
			: {})
	}))
}

/**
 * The store-level return policy, or undefined when the store has not published one. returnMethod
 * and returnFees come from src/lib/config/policy.ts and are omitted while those are null.
 */
export function returnPolicyOf(input: {
	stated: boolean
	origin: string
	countries: string[]
	fallbackCountry?: string
	days?: number
	method?: keyof typeof METHOD_URL | null
	fees?: keyof typeof FEES_URL | null
}) {
	if (!input.stated) return undefined
	const method = input.method === undefined ? RETURN_METHOD : input.method
	const fees = input.fees === undefined ? RETURN_FEES : input.fees
	return {
		'@type': 'MerchantReturnPolicy',
		applicableCountry: input.countries.length ? input.countries : input.fallbackCountry,
		returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
		merchantReturnDays: input.days ?? RETURN_WINDOW_DAYS,
		merchantReturnLink: `${input.origin}/refund-policy`,
		...(method ? { returnMethod: METHOD_URL[method] } : {}),
		...(fees ? { returnFees: FEES_URL[fees] } : {})
	}
}

/** One Offer. Shipping and returns the API carries for the product win over the store-level ones. */
export function offerOf(args: {
	item: { url: string; price?: number; availability: string }
	product: any
	currency: string | undefined
	priceValidUntil: string
	condition: string | undefined
	shippingDetails: any[]
	returnPolicy: any
}) {
	const p = args.product
	const shipping = p?.shippingDetails
		? { '@type': 'OfferShippingDetails', ...p.shippingDetails }
		: args.shippingDetails.length
			? args.shippingDetails
			: undefined
	const returns = p?.hasMerchantReturnPolicy
		? { '@type': 'MerchantReturnPolicy', ...args.returnPolicy, ...p.hasMerchantReturnPolicy }
		: args.returnPolicy
	return {
		'@type': 'Offer',
		url: args.item.url,
		priceCurrency: args.currency,
		price: args.item.price,
		availability: args.item.availability,
		priceValidUntil: args.priceValidUntil,
		itemCondition: args.condition,
		...(shipping ? { shippingDetails: shipping } : {}),
		...(returns ? { hasMerchantReturnPolicy: returns } : {})
	}
}
