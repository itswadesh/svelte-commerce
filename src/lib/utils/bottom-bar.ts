// The mobile bottom bar belongs to the home page only (owner, 18 Dec 2026). The storefront has no
// locale-prefixed routes, so home is "/" (a trailing slash or an empty path counts too).
export function isHomePath(pathname: string | null | undefined): boolean {
	return !pathname || pathname.replace(/\/+$/, '') === ''
}

export function showsBottomBar(pathname: string | null | undefined, enabled: boolean): boolean {
	return !!enabled && isHomePath(pathname)
}
