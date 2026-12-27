import type { RequestHandler } from '@sveltejs/kit'
import { layoutServer } from '$lib/core/load-functions/index.js'
import { publishedThemeSettings } from '$lib/composer/theme-settings.js'
import { resolveStorefrontTheme } from '$lib/theme/index.js'
import { buildManifest, FALLBACK_ICON, imageSize, storeIcon, storeThemeColor, type ImageSize } from '$lib/pwa/manifest'
import { services } from 'kitcommerce.config'
import { activeBackendProxy } from '$lib/core/connectors/init'
import { gocommerceEngine, gocommerceEngineInside } from '$lib/server/gocommerce'
import { iconTarget, readIcon, type IconSourceOptions } from '$lib/server/icon-source'

// The web app manifest that lets a shopper install the store from the browser. One deployment serves
// many stores by host, so it is built per request from this host's store record, never a static file.

// An icon's measured size, by its address (a store's icon has its own address, so two stores never
// share an entry). Null remembers an icon that could not be read, so a broken one is not refetched
// on every request.
const sizes = new Map<string, ImageSize | null>()
const MAX_ICONS = 500

async function measure(src: string, where: IconSourceOptions): Promise<ImageSize | null> {
	if (sizes.has(src)) return sizes.get(src) ?? null
	// Only where a store's pictures live is read (icon-source.ts): an icon anywhere else is listed
	// without a size rather than fetched.
	const target = iconTarget(src, where)
	const bytes = target ? await readIcon(target) : null
	const size = bytes ? imageSize(bytes) : null
	sizes.set(src, size)
	if (sizes.size > MAX_ICONS) sizes.delete(sizes.keys().next().value as string)
	return size
}

export const GET: RequestHandler = async (event) => {
	if (event.locals?.storeNotFound) return new Response('Not found', { status: 404 })
	const host = event.request.headers.get('host') ?? event.url.host
	const [layout, tokens] = await Promise.all([layoutServer(event as any).catch(() => null), publishedThemeSettings(services as object, host)])
	const store: any = (layout as any)?.store ?? null
	const favicon = typeof store?.favicon === 'string' && store.favicon ? store.favicon : ''
	const where: IconSourceOptions = {
		origin: event.url.origin,
		proxyPath: activeBackendProxy()?.path,
		engine: gocommerceEngine(),
		engineInside: gocommerceEngineInside(),
		cdn: store?.plugins?.imageCdn?.url
	}
	const icon = favicon ? storeIcon(favicon, /\.svg(\?|$)/i.test(favicon) ? null : await measure(favicon, where)) : FALLBACK_ICON
	const manifest = buildManifest({
		name: store?.name,
		host: event.url.hostname,
		themeColor: storeThemeColor(resolveStorefrontTheme(store).name, tokens, store?.cssVariables),
		icon
	})
	return new Response(JSON.stringify(manifest), {
		headers: {
			'content-type': 'application/manifest+json',
			// Short, and private: no shared cache may hold one store's manifest, whatever it keys on.
			'cache-control': 'private, max-age=600'
		}
	})
}
