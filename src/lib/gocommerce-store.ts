import { env } from '$env/dynamic/public'

// The connector's rule for which store a host sells for: acme.<base domain> is acme, and the
// configured store has any other host. Failing both the host itself goes, which the engine reads
// as a store's verified domain. Shared by the server (sitemaps) and the browser (the editor bridge), since
// the /backend proxy forwards a call to the engine without naming its store.
export function storeFor(hostname: string) {
	const suffix = env.PUBLIC_GOCOMMERCE_BASE_DOMAIN ? `.${env.PUBLIC_GOCOMMERCE_BASE_DOMAIN}` : ''
	if (suffix && hostname.endsWith(suffix)) {
		const slug = hostname.slice(0, -suffix.length)
		if (!slug.includes('.')) return slug
	}
	return env.PUBLIC_GOCOMMERCE_STORE || hostname
}
