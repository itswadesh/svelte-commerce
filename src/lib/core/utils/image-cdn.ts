import { getImageCDNUrl as coreImageCDNUrl } from '@misiki/kitcommerce-core/utils'
import { activeBackendProxy } from '$lib/core/connectors/init'

// What the engine's resizer decodes (GoCommerce D142): it answers a WebP, AVIF or GIF with a
// redirect to the original, which would only add a hop. Those formats are compact already.
const RESIZABLE = /\.(png|jpe?g)$/i
// The engine's own pictures: uploads and the sample shops'. Anything else under the proxy mount
// (a layout's built-in photo) is not in its allow-list and would 404.
const ENGINE_PICTURE = /^\/(media|sample-media)\//

/**
 * The resized address of a picture, or the picture itself when it cannot be resized.
 *
 * The connector hands uploads over as site-relative paths through its proxy mount
 * ("/backend/media/stores/…/logo.png"). The core helper parses its input with `new URL(orig)`,
 * which throws on a relative path and returns it unchanged, so no uploaded picture was ever
 * resized: a 1 MB logo and 2.6 MB product PNGs went out at full size (a1star, 2026-12-12). And the
 * engine's resizer knows the picture as "/media/…", without the storefront's mount. So the mount is
 * cut off and the path given an origin the core helper can parse; it uses only the path.
 */
export function getImageCDNUrl(orig: string, width?: number | string, height?: number | string, quality?: number): string {
	if (!orig?.startsWith('/') || orig.startsWith('//')) return coreImageCDNUrl(orig, width, height, quality)
	const mount = activeBackendProxy()?.path
	const path = mount && orig.startsWith(`${mount}/`) ? orig.slice(mount.length) : ''
	const bare = path.split(/[?#]/)[0]
	if (!ENGINE_PICTURE.test(bare) || !RESIZABLE.test(bare)) return orig
	const parseable = `http://engine${path}`
	const resized = coreImageCDNUrl(parseable, width, height, quality)
	// No CDN on this store: the core helper hands its input back, which must not leak out.
	return resized === parseable ? orig : resized
}

/**
 * A width-descriptor srcset of a picture through the resizer, one rendition per width. Empty when
 * every width comes back as the same address (no CDN, or a picture it cannot resize), which would
 * offer the browser nothing and claim sizes that do not exist (SNX-034).
 */
export function cdnSrcset(src: string, widths: number[]): string {
	const urls = widths.map((w) => getImageCDNUrl(src, w, 0))
	if (new Set(urls).size < 2) return ''
	return urls.map((url, i) => `${url} ${widths[i]}w`).join(', ')
}

// A page section's picture can span a computer screen, so its widths run past a product card's.
const SECTION_WIDTHS = [480, 640, 768, 1024, 1280, 1600, 1920]

/**
 * A merchant's page-section picture (a hero, spotlight, slide) as the resizer offers it. Those went
 * out as uploaded: an 8.5 MB PNG hero was a phone's whole first screen, and its LCP ran past 20 s on
 * mobile data (2026-12-14). Unresizable pictures and stores without a CDN keep their own address.
 */
export function sectionPicture(src: string): { src: string; srcset: string | undefined } {
	const srcset = src ? cdnSrcset(src, SECTION_WIDTHS) : ''
	return srcset ? { src: getImageCDNUrl(src, 1280, 0), srcset } : { src, srcset: undefined }
}
