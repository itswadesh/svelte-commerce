/**
 * Cleans merchant HTML down to plain formatting, synchronously, with the same result on the server
 * and in the browser.
 *
 * The footer used to wait on kitcommerce-core's `sanitize()`, which is async because it loads jsdom
 * on the server. Inside `{#await}` the server sent the pending branch, an empty block, so the
 * footer text arrived only after hydration and pushed the footer down by its whole height. On a
 * reload lower down the page, the restored scroll position was clamped against the shorter page
 * and the content then moved (a store's report, 25 Dec 2026). This needs no document: it reads the
 * markup as text and writes new markup from scratch, so the cleaned HTML is in the server's page.
 *
 * Nothing from the input is copied through as markup. Each tag on the allow list is written out
 * again with only its allowed attributes, each value decoded, checked and re-escaped; every other
 * tag is dropped (and with it its contents, as before); text has `<` and `>` escaped. So the only
 * tags in the output are ones written here, and every tag opened is closed.
 */

// The formatting the footer has always allowed, and the attributes each may keep.
const HTML_TAGS: Record<string, readonly string[]> = {
	a: ['href', 'target', 'rel', 'class', 'style'],
	b: ['class', 'style'],
	i: ['class', 'style'],
	em: ['class', 'style'],
	strong: ['class', 'style'],
	p: ['class', 'style'],
	br: ['class', 'style'],
	ul: ['class', 'style'],
	ol: ['class', 'style'],
	li: ['class', 'style'],
	h1: ['class', 'style'],
	h2: ['class', 'style'],
	h3: ['class', 'style'],
	h4: ['class', 'style'],
	h5: ['class', 'style'],
	h6: ['class', 'style'],
	span: ['class', 'style'],
	div: ['class', 'style']
}

// Icons. The old sanitizer let an <svg> through untouched, scripts and handlers included; this
// keeps the drawing elements and their presentation attributes only (no href, no animation).
const SVG_ATTRS = [
	'class',
	'style',
	'id',
	'viewbox',
	'width',
	'height',
	'xmlns',
	'fill',
	'fill-rule',
	'fill-opacity',
	'stroke',
	'stroke-width',
	'stroke-linecap',
	'stroke-linejoin',
	'stroke-miterlimit',
	'stroke-opacity',
	'stroke-dasharray',
	'stroke-dashoffset',
	'clip-rule',
	'clip-path',
	'opacity',
	'transform',
	'd',
	'cx',
	'cy',
	'r',
	'rx',
	'ry',
	'x',
	'y',
	'x1',
	'y1',
	'x2',
	'y2',
	'points',
	'offset',
	'stop-color',
	'stop-opacity',
	'gradientunits',
	'gradienttransform',
	'preserveaspectratio',
	'role',
	'aria-hidden',
	'aria-label',
	'focusable'
] as const
const SVG_TAGS = new Set([
	'svg',
	'g',
	'path',
	'circle',
	'ellipse',
	'line',
	'polyline',
	'polygon',
	'rect',
	'title',
	'desc',
	'defs',
	'lineargradient',
	'radialgradient',
	'stop',
	'clippath'
])

// Elements whose contents are raw text to the browser: skipped whole, to their closing tag.
const RAW_TEXT = new Set(['script', 'style', 'textarea', 'title', 'xmp', 'iframe', 'noembed', 'noframes', 'noscript', 'plaintext', 'template'])
// Elements with no contents: dropped on their own.
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'keygen', 'link', 'meta', 'param', 'source', 'track', 'wbr'])
const BLOCK = new Set(['p', 'div', 'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'])
const INLINE = new Set(['a', 'b', 'i', 'em', 'strong', 'span'])
const SAFE_SCHEMES = new Set(['http', 'https', 'mailto', 'tel'])
const UNSAFE_CSS = /expression\s*\(|javascript:|vbscript:|behavior\s*:|-moz-binding|@import/i

const NAMED: Record<string, string> = {
	amp: '&',
	lt: '<',
	gt: '>',
	quot: '"',
	apos: "'",
	nbsp: '\u00a0',
	colon: ':',
	tab: '\t',
	newline: '\n'
}

/** Decodes character references, with or without their semicolon, as a browser would in an attribute. */
function decode(value: string): string {
	return value.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);?/gi, (whole, ref: string) => {
		if (ref[0] === '#') {
			const code = ref[1] === 'x' || ref[1] === 'X' ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10)
			return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '\ufffd'
		}
		return NAMED[ref.toLowerCase()] ?? whole
	})
}

const escapeAttr = (value: string) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const escapeText = (value: string) => value.replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** A link is kept only when it is relative or uses a scheme that cannot run code. */
function safeHref(value: string): boolean {
	// The URL parser ignores tabs and newlines anywhere and controls and spaces at the ends.
	const url = value.replace(/[\u0000-\u0020\u007f]/g, '').toLowerCase()
	const scheme = /^([a-z][a-z0-9+.-]*):/.exec(url)
	return !scheme || SAFE_SCHEMES.has(scheme[1])
}

function cleanAttrs(tag: string, attrs: [string, string][], inSvg: boolean): string {
	const allowed: readonly string[] = inSvg ? SVG_ATTRS : HTML_TAGS[tag]
	const kept = new Map<string, string>()
	for (const [rawName, rawValue] of attrs) {
		const name = rawName.toLowerCase()
		if (!allowed.includes(name) || kept.has(name)) continue
		const value = decode(rawValue)
		if (name === 'href' && !safeHref(value)) continue
		if (name === 'style' && UNSAFE_CSS.test(value)) continue
		if (name === 'target' && !['_blank', '_self', '_parent', '_top'].includes(value.toLowerCase())) continue
		kept.set(name, value)
	}
	// A link opening a new tab gets no handle on this page.
	if (kept.get('target')?.toLowerCase() === '_blank' && !/\bnoopener\b/i.test(kept.get('rel') ?? '')) {
		kept.set('rel', `${kept.get('rel') ?? ''} noopener noreferrer`.trim())
	}
	return [...kept].map(([name, value]) => ` ${name}="${escapeAttr(value)}"`).join('')
}

type Tag = { end: boolean; name: string; attrs: [string, string][]; selfClosing: boolean; next: number }

/** Reads one tag starting at `start` (a `<` followed by a letter or `/letter`), as the HTML tokenizer does. */
function readTag(html: string, start: number): Tag | null {
	const head = /<(\/?)([a-zA-Z][^\s/>]*)/y
	head.lastIndex = start
	const m = head.exec(html)
	if (!m) return null
	const attrs: [string, string][] = []
	let j = head.lastIndex
	let selfClosing = false
	while (j < html.length) {
		while (j < html.length && /[\s/]/.test(html[j])) {
			selfClosing = html[j] === '/'
			j++
		}
		if (j >= html.length) break
		if (html[j] === '>') {
			j++
			return { end: !!m[1], name: m[2].toLowerCase(), attrs, selfClosing, next: j }
		}
		selfClosing = false
		let k = j + 1
		while (k < html.length && !/[\s/>=]/.test(html[k])) k++
		const name = html.slice(j, k)
		while (k < html.length && /\s/.test(html[k])) k++
		let value = ''
		if (html[k] === '=') {
			k++
			while (k < html.length && /\s/.test(html[k])) k++
			const quote = html[k]
			if (quote === '"' || quote === "'") {
				const close = html.indexOf(quote, k + 1)
				const stop = close < 0 ? html.length : close
				value = html.slice(k + 1, stop)
				k = stop + 1
			} else {
				const from = k
				while (k < html.length && !/[\s>]/.test(html[k])) k++
				value = html.slice(from, k)
			}
		}
		attrs.push([name, value])
		j = k
	}
	// A tag left open at the end of the input is no tag: the browser drops it, and so does this.
	return { end: !!m[1], name: m[2].toLowerCase(), attrs, selfClosing, next: html.length }
}

export function safeHtml(html: string | null | undefined): string {
	if (!html) return ''
	const lower = html.toLowerCase()
	let out = ''
	const open: string[] = []
	// While inside a dropped element: its name and how deep in it the reader is.
	let skip: { name: string; depth: number } | null = null
	const closeTo = (index: number) => {
		while (open.length > index) out += `</${open.pop()}>`
	}
	const inSvg = () => open.includes('svg')

	let i = 0
	while (i < html.length) {
		const lt = html.indexOf('<', i)
		const text = html.slice(i, lt < 0 ? html.length : lt)
		if (text && !skip) out += escapeText(text)
		if (lt < 0) break
		i = lt

		if (html.startsWith('<!--', i)) {
			const end = html.indexOf('-->', i + 4)
			i = end < 0 ? html.length : end + 3
			continue
		}
		if (html[i + 1] === '!' || html[i + 1] === '?') {
			const end = html.indexOf('>', i)
			i = end < 0 ? html.length : end + 1
			continue
		}
		const tag = readTag(html, i)
		if (!tag) {
			if (!skip) out += '&lt;'
			i++
			continue
		}
		i = tag.next
		const { name } = tag

		if (tag.end) {
			if (skip) {
				if (name === skip.name && --skip.depth === 0) skip = null
				continue
			}
			const at = open.lastIndexOf(name)
			if (at >= 0) closeTo(at)
			continue
		}

		// Raw text runs to its closing tag whatever it contains, so it is skipped the same way inside a
		// dropped element. An <svg>'s <title> is ordinary markup, not raw text.
		if (RAW_TEXT.has(name) && !(name === 'title' && !skip && inSvg())) {
			const end = lower.indexOf(`</${name}`, i)
			if (end < 0) {
				i = html.length
			} else {
				const close = html.indexOf('>', end)
				i = close < 0 ? html.length : close + 1
			}
			continue
		}
		if (skip) {
			if (name === skip.name && !VOID.has(name) && !tag.selfClosing) skip.depth++
			continue
		}

		const svg = inSvg()
		const allowed = svg ? SVG_TAGS.has(name) : name in HTML_TAGS || name === 'svg'
		if (!allowed) {
			if (!VOID.has(name) && !tag.selfClosing) skip = { name, depth: 1 }
			continue
		}

		// The breaks the browser makes itself: a block ends an open paragraph, a list item or heading
		// ends the one before it. Written out explicitly, the markup means the same thing when re-read.
		if (!svg && BLOCK.has(name)) {
			const p = open.lastIndexOf('p')
			if (p >= 0 && open.slice(p + 1).every((t) => INLINE.has(t))) closeTo(p)
			if (name === 'li') {
				const li = open.lastIndexOf('li')
				if (li >= 0 && li > Math.max(open.lastIndexOf('ul'), open.lastIndexOf('ol'))) closeTo(li)
			}
			if (/^h[1-6]$/.test(name) && /^h[1-6]$/.test(open[open.length - 1] ?? '')) closeTo(open.length - 1)
		}

		const attrs = cleanAttrs(name, tag.attrs, svg || name === 'svg')
		if (name === 'br') {
			out += `<br${attrs}>`
		} else if (tag.selfClosing && (svg || name === 'svg')) {
			out += `<${name}${attrs}></${name}>`
		} else {
			out += `<${name}${attrs}>`
			open.push(name)
		}
	}
	closeTo(0)
	return out
}
