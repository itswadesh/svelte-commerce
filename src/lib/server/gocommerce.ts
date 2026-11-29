import { env } from '$env/dynamic/public'
import { env as privateEnv } from '$env/dynamic/private'
import { services } from 'kitcommerce.config'

type StoreRules = {
	connectorName?: string
	storeForHost?: (host: string | undefined, baseDomain: string | undefined) => string | undefined
	ownDomain?: (host: string | undefined, baseDomain: string | undefined) => string | undefined
}

const connector = services as unknown as StoreRules

/** The engine's address on this server, when the connector in use is GoCommerce's. */
export const gocommerceEngine = () => (connector.connectorName === 'gocommerce' ? env.PUBLIC_GOCOMMERCE_API_URL || undefined : undefined)

/**
 * The engine as this server's proxies reach it: GOCOMMERCE_INTERNAL_URL when set (the engine on the
 * host's private network), else the public address. Server-only, so the private name never reaches a
 * page. It matters for the shopper's address: on the private network the engine sees this server,
 * which it trusts to say who the shopper is (GOCOMMERCE_TRUSTED_PROXIES); through the public address
 * it sees a CDN edge instead, and counts every shopper's sign-ins and reports against that.
 */
export const gocommerceEngineInside = () => (gocommerceEngine() ? privateEnv.GOCOMMERCE_INTERNAL_URL || gocommerceEngine() : undefined)

/** The store a host belongs to, by the rule the connector's own calls use (BaseService.store). */
export function gocommerceStore(host: string): string | undefined {
	const base = env.PUBLIC_GOCOMMERCE_BASE_DOMAIN || undefined
	return connector.storeForHost?.(host, base) ?? (env.PUBLIC_GOCOMMERCE_STORE || undefined) ?? connector.ownDomain?.(host, base)
}
