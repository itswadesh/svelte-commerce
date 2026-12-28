import { env } from '$env/dynamic/public'
import type { RequestHandler } from '@sveltejs/kit'
import { storeFor } from '$lib/gocommerce-store'
import { storeAppDownload } from '$lib/server/store-app'

// The store's Android app, on the store's own host: the footer links here and its QR points here.
// The engine keeps the build (its store-app module); on another backend there is none, so a 404.
export const GET: RequestHandler = ({ url }) => storeAppDownload(env.PUBLIC_GOCOMMERCE_API_URL || undefined, storeFor(url.hostname))
