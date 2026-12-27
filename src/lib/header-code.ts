// A store's pasted header code (GoCommerce D527), split into what the server may write into every
// page before the shopper's cookie choice and what must wait for a yes to marketing
// (store-header-code.svelte).
//
// An allowlist, not a denylist: the server writes only tags that can neither run code nor load
// anything, rebuilt from their parsed attributes, never copied from the store's text. Everything
// else, including anything this tokenizer cannot read, waits for consent. Merchants paste their
// Meta and Google pixels here, and site verification (Search Console and the like) needs its
// <meta> in the server's HTML, so that is what the allowlist is for.

type Attr = { name: string; value: string }
type Token =
	| { kind: 'tag'; name: string; attrs: Attr[]; text: string; raw: string; selfClosing: boolean }
	| { kind: 'end'; name: string; raw: string }
	| { kind: 'other'; raw: string }

// Elements whose content is text, not markup: a tag written inside one of them (in a script's
// string, say) is that text, and must never be pulled out on its own.
const RAW_TEXT = new Set(['script', 'style', 'title', 'textarea', 'xmp', 'iframe', 'noembed', 'noframes', 'noscript', 'template'])
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'])

const isSpace = (c: string) => c === ' ' || c === '\t' || c === '\n' || c === '\r' || c === '\f'

/**
 * The code as a list of tokens, the way a browser's tokenizer reads attributes: quoted values may
 * hold `>`, a slash or a quote ends an attribute name as well as a space does. Returns null for
 * anything it cannot read to the end, which then waits for consent whole.
 */
export function tokenize(html: string): Token[] | null {
	const out: Token[] = []
	let i = 0
	const n = html.length
	while (i < n) {
		const lt = html.indexOf('<', i)
		if (lt < 0) {
			out.push({ kind: 'other', raw: html.slice(i) })
			break
		}
		if (lt > i) out.push({ kind: 'other', raw: html.slice(i, lt) })
		i = lt
		// "<!-->" and "<!--->" are whole, empty comments to a browser, not the start of a long one.
		const empty = /^<!---?>/.exec(html.slice(i, i + 6))
		if (empty) {
			out.push({ kind: 'other', raw: empty[0] })
			i += empty[0].length
			continue
		}
		if (html.startsWith('<!--', i)) {
			const end = html.indexOf('-->', i + 4)
			if (end < 0) return null
			out.push({ kind: 'other', raw: html.slice(i, end + 3) })
			i = end + 3
			continue
		}
		const end = /^<\/([a-zA-Z][a-zA-Z0-9-]*)[^>]*>/.exec(html.slice(i))
		if (end) {
			out.push({ kind: 'end', name: end[1].toLowerCase(), raw: end[0] })
			i += end[0].length
			continue
		}
		const open = /^<([a-zA-Z][a-zA-Z0-9-]*)/.exec(html.slice(i))
		if (!open) {
			// A "<" that starts no tag (a doctype, a stray character): code, as written.
			out.push({ kind: 'other', raw: '<' })
			i++
			continue
		}
		const name = open[1].toLowerCase()
		let j = i + open[0].length
		const attrs: Attr[] = []
		let selfClosing = false
		let closed = false
		while (j < n) {
			const c = html[j]
			if (isSpace(c)) {
				j++
				continue
			}
			if (c === '>') {
				closed = true
				j++
				break
			}
			if (c === '/') {
				selfClosing = html[j + 1] === '>'
				j++
				continue
			}
			// An attribute name runs to a space, a slash, a ">" or an "=" (the first character may be "=").
			let k = j + 1
			while (k < n && !isSpace(html[k]) && html[k] !== '/' && html[k] !== '>' && html[k] !== '=') k++
			const attrName = html.slice(j, k).toLowerCase()
			j = k
			while (j < n && isSpace(html[j])) j++
			let value = ''
			if (html[j] === '=') {
				j++
				while (j < n && isSpace(html[j])) j++
				const q = html[j]
				if (q === '"' || q === "'") {
					const close = html.indexOf(q, j + 1)
					if (close < 0) return null
					value = html.slice(j + 1, close)
					j = close + 1
				} else {
					let k2 = j
					while (k2 < n && !isSpace(html[k2]) && html[k2] !== '>') k2++
					value = html.slice(j, k2)
					j = k2
				}
			}
			attrs.push({ name: attrName, value: decodeEntities(value) })
		}
		if (!closed) return null
		let text = ''
		let raw = html.slice(i, j)
		if (RAW_TEXT.has(name) && !selfClosing) {
			const rest = html.slice(j)
			const close = new RegExp(`</${name}(?=[\\s/>])[^>]*>`, 'i').exec(rest)
			if (!close) return null
			// "<!--" inside a script changes where a browser ends it (the script's escaped states):
			// rather than follow those rules, a script with one cannot be read here, and waits whole.
			if (name === 'script' && rest.slice(0, close.index).includes('<!--')) return null
			text = rest.slice(0, close.index)
			raw = html.slice(i, j + close.index + close[0].length)
			j += close.index + close[0].length
		}
		out.push({ kind: 'tag', name, attrs, text, raw, selfClosing })
		i = j
	}
	return out
}

// The character references a store's code is likely to use. Values are decoded once here and
// escaped once on the way out, so "&amp;" in an address stays one "&"; a reference not listed stays
// as written, and is escaped as text, which is what the page then shows.
const NAMED: Record<string, string> = {
	amp: '&',
	lt: '<',
	gt: '>',
	quot: '"',
	apos: "'",
	nbsp: '\u00a0',
	copy: '\u00a9',
	reg: '\u00ae',
	trade: '\u2122',
	hellip: '\u2026',
	mdash: '\u2014',
	ndash: '\u2013',
	laquo: '\u00ab',
	raquo: '\u00bb',
	lsquo: '\u2018',
	rsquo: '\u2019',
	ldquo: '\u201c',
	rdquo: '\u201d'
}

export function decodeEntities(v: string): string {
	return v.replace(/&(#[xX][0-9a-fA-F]{1,6}|#[0-9]{1,7}|[a-zA-Z]+);/g, (whole, ref: string) => {
		if (ref[0] !== '#') return NAMED[ref] ?? whole
		const code = ref[1] === 'x' || ref[1] === 'X' ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10)
		return code > 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff) ? String.fromCodePoint(code) : '\ufffd'
	})
}

const escapeAttr = (v: string) => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const escapeText = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const build = (name: string, attrs: Attr[]) => `<${name}${attrs.map((a) => ` ${a.name}="${escapeAttr(a.value)}"`).join('')}>`

/** Only the attributes listed, each once; anything else and the tag is not inert. */
function onlyAttrs(attrs: Attr[], allowed: Set<string>): boolean {
	const seen = new Set<string>()
	for (const a of attrs) {
		if (!allowed.has(a.name) || seen.has(a.name)) return false
		seen.add(a.name)
	}
	return true
}

const META_ATTRS = new Set(['name', 'property', 'content'])
const LINK_ATTRS = new Set(['rel', 'href', 'sizes', 'type', 'hreflang', 'media', 'title'])
const LINK_RELS = new Set(['icon', 'shortcut', 'apple-touch-icon', 'canonical', 'alternate', 'manifest', 'me'])
const STYLE_ATTRS = new Set(['media'])

// Rels the browser fetches on every page (the icon, the manifest): only from the store itself.
const FETCHED_RELS = new Set(['icon', 'shortcut', 'apple-touch-icon', 'manifest'])

/** Whether an address is the store's own: relative, or on `origin` when it is known. */
function sameOrigin(href: string, origin?: string): boolean {
	const v = href.trim().replace(/[\u0000-\u0020]/g, '')
	if (!/^[a-z][a-z0-9+.-]*:/i.test(v) && !v.startsWith('//') && !v.startsWith('\\') && !v.startsWith('/\\')) return true
	if (!origin) return false
	try {
		return new URL(v).origin === new URL(origin).origin
	} catch {
		return false
	}
}

// A web address the browser treats as a page, not as code: http(s), or one relative to the store.
function safeHref(href: string): boolean {
	const v = href.trim()
	if (!v) return false
	// A scheme is anything before a colon that comes before any slash, query or fragment.
	const scheme = /^([^/?#]*):/.exec(v.replace(/[\u0000-\u0020]/g, ''))
	return !scheme || /^https?$/i.test(scheme[1])
}

/** The tag rebuilt from its parsed parts when it is on the allowlist, else null. */
function inertTag(t: Extract<Token, { kind: 'tag' }>, origin?: string): string | null {
	const get = (name: string) => t.attrs.find((a) => a.name === name)?.value
	switch (t.name) {
		case 'meta':
			// name= or property= with content=: verification and social tags. No http-equiv (a refresh
			// is a redirect), no charset.
			if (!onlyAttrs(t.attrs, META_ATTRS) || get('content') === undefined || (get('name') === undefined) === (get('property') === undefined))
				return null
			return build('meta', t.attrs)
		case 'link': {
			// Links a browser does not fetch as code: icons, the canonical address, alternates,
			// the manifest. No preload, prefetch, stylesheet or import.
			if (!onlyAttrs(t.attrs, LINK_ATTRS)) return null
			const rels = String(get('rel') ?? '')
				.toLowerCase()
				.split(/\s+/)
				.filter(Boolean)
			if (!rels.length || !rels.every((r) => LINK_RELS.has(r)) || rels.every((r) => r === 'shortcut')) return null
			if (!safeHref(get('href') ?? '')) return null
			// An icon or manifest from another site is a request to it on every page: it waits.
			if (rels.some((r) => FETCHED_RELS.has(r)) && !sameOrigin(get('href') ?? '', origin)) return null
			return build('link', t.attrs)
		}
		case 'title':
			if (t.attrs.length) return null
			return `<title>${escapeText(decodeEntities(t.text))}</title>`
		case 'style':
			// Rules that load nothing: no url() or src(), no @import, no image-set(), and no escapes that
			// could spell any of them.
			if (!onlyAttrs(t.attrs, STYLE_ATTRS) || /url\s*\(|src\s*\(|@import|image-set|expression\s*\(|\\|<\//i.test(t.text)) return null
			return build('style', t.attrs) + t.text + '</style>'
		default:
			return null
	}
}

/**
 * A store's header code split in two: `inert`, rebuilt allowlisted tags the server writes into
 * every page, and `code`, the rest as the store wrote it, which waits for a yes to marketing.
 */
export function splitHeaderCode(html: string | null | undefined, origin?: string): { inert: string; code: string } {
	const source = String(html ?? '')
	const tokens = tokenize(source)
	if (!tokens) return { inert: '', code: source.trim() }
	const inert: string[] = []
	let code = ''
	// Only a tag at the top level is taken out: one inside another element belongs to it.
	let depth = 0
	for (const t of tokens) {
		if (t.kind === 'other') {
			// Comments say nothing to anyone; text and the rest stay with the code.
			if (!t.raw.startsWith('<!--')) code += t.raw
			continue
		}
		if (t.kind === 'end') {
			depth = Math.max(0, depth - 1)
			code += t.raw
			continue
		}
		const tag = depth === 0 ? inertTag(t, origin) : null
		if (tag) {
			inert.push(tag)
			continue
		}
		code += t.raw
		if (!VOID.has(t.name) && !RAW_TEXT.has(t.name) && !t.selfClosing) depth++
	}
	return { inert: inert.join('\n'), code: code.trim() }
}
