// One log line per Content-Security-Policy report, with nothing about the shopper in it: the page's
// path without its query, the directive, and the origin (not the full address) of what was refused.
// At most LIMIT lines a minute per server, so a page that trips the policy on every view cannot fill
// the log.

const LIMIT = 60
let windowStart = 0
let written = 0

const pathOf = (url: unknown) => {
	try {
		return new URL(String(url)).pathname
	} catch {
		return ''
	}
}

const originOf = (url: unknown) => {
	const s = String(url ?? '')
	// `inline`, `eval`, `self` and the like are keywords, not addresses.
	if (!s.includes(':') || /^(inline|eval|self|data|blob|wasm-eval|trusted-types-sink)$/.test(s)) return s
	try {
		return new URL(s).origin
	} catch {
		return s.split(/[/?#]/)[0]
	}
}

export function cspReportLine(body: string, now = Date.now()): string | null {
	let report: Record<string, unknown> | undefined
	try {
		const parsed = JSON.parse(body)
		report = (parsed?.['csp-report'] ?? (Array.isArray(parsed) ? parsed[0]?.body : undefined)) as Record<string, unknown> | undefined
	} catch {
		return null
	}
	if (!report || typeof report !== 'object') return null
	if (now - windowStart > 60_000) {
		windowStart = now
		written = 0
	}
	if (++written > LIMIT) return null
	const directive = report['effective-directive'] ?? report.effectiveDirective ?? report['violated-directive'] ?? ''
	const blocked = report['blocked-uri'] ?? report.blockedURL ?? ''
	const page = report['document-uri'] ?? report.documentURL
	return `csp report-only: ${String(directive).slice(0, 60)} would block ${originOf(blocked).slice(0, 120)} on ${pathOf(page).slice(0, 120)}`
}
