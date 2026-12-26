// $app/server for unit tests: there is never a request, as at a server's boot.
export function getRequestEvent(): never {
	throw new Error('getRequestEvent called outside a request')
}
