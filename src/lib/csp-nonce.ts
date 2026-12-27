// The nonce SvelteKit put on this page's own scripts (kit.csp in svelte.config.js), for a script the
// storefront writes into the page itself. 'strict-dynamic' already trusts a script that the page's own
// code creates; the nonce keeps it running if the policy is ever tightened past that. The browser hides
// the attribute's value from getAttribute once the page has parsed, so it is read from the property.
export function pageNonce(doc: Pick<Document, 'querySelector'> = document): string {
	return doc.querySelector<HTMLScriptElement>('script[nonce]')?.nonce ?? ''
}
