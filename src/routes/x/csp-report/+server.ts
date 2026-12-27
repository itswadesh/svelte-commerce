import type { RequestHandler } from '@sveltejs/kit'
import { cspReportLine } from '$lib/server/csp-report'
import { refuseCrossSite } from '$lib/server/same-origin'

// Where browsers send what the report-only Content-Security-Policy would have blocked (kit.csp in
// svelte.config.js), so the server log shows what enforcing it would stop before anyone turns it on.
export const POST: RequestHandler = async ({ request }) => {
	refuseCrossSite(request)
	const line = cspReportLine(await request.text().catch(() => ''))
	if (line) console.warn(line)
	return new Response(null, { status: 204 })
}
