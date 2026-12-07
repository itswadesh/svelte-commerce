import { services } from 'kitcommerce.config'

// Warranty registration (GoCommerce D462): the engine's ext/warranty, off until the store switches it
// on. Everything goes through the engine from the server, so the invoice never sits in the browser's
// reach of anything but the form that sends it.

type PublicPlugin = { key?: string; settings?: Record<string, unknown> }

/** The store's warranty settings while it is on, or null. */
export function warrantyFrom(plugins: PublicPlugin[] | null | undefined): { allowSerial: boolean } | null {
	const p = plugins?.find((x) => x?.key === 'warranty')
	return p ? { allowSerial: p.settings?.allow_serial === true } : null
}

export async function warrantySettings(): Promise<{ allowSerial: boolean } | null> {
	const plugins = Reflect.get(services, 'pluginsService') as { list?: () => Promise<{ data?: PublicPlugin[] } | null | undefined> } | undefined
	try {
		return warrantyFrom((await plugins?.list?.())?.data)
	} catch {
		return null
	}
}

/** The fields the engine takes, and nothing else the browser may have added. */
export const REGISTER_FIELDS = ['order_number', 'serial_number', 'product_id', 'purchased_on', 'name', 'email', 'phone'] as const

/** The registration as the engine wants it: the known fields, trimmed, and the invoice. */
export function registrationBody(form: FormData): FormData {
	const out = new FormData()
	for (const k of REGISTER_FIELDS) {
		const v = form.get(k)
		if (typeof v === 'string' && v.trim()) out.set(k, v.trim())
	}
	const file = form.get('file')
	if (file instanceof File && file.size > 0) out.set('file', file, file.name)
	return out
}

/** The engine's sentence for a refusal, or a plain one when it gave none. */
export async function engineMessage(res: Response | null): Promise<string> {
	if (!res) return 'The shop could not be reached. Try again in a moment.'
	if (res.status === 429) return 'Too many registrations from here. Try again in a few minutes.'
	try {
		const msg = (await res.json())?.error?.message
		if (typeof msg === 'string' && msg) return msg.charAt(0).toUpperCase() + msg.slice(1) + (msg.endsWith('.') ? '' : '.')
	} catch {
		/* not JSON */
	}
	return 'That did not work. Check the details and try again.'
}
