import { describe, expect, it } from 'vitest'
import { splitHeaderCode, tokenize } from '$lib/header-code'

// What the server would write before the shopper's choice.
const inertOf = (html: string) => splitHeaderCode(html).inert
const held = (html: string) => {
	const { inert, code } = splitHeaderCode(html)
	expect(inert, html).toBe('')
	expect(code, html).not.toBe('')
}

describe('header code: what the server may write before consent', () => {
	it('keeps site verification tags server-side, rebuilt', () => {
		const search = '<meta name="google-site-verification" content="AbC-123_xyz" />'
		const bing = "<meta name='msvalidate.01' content='0123ABCD'>"
		const og = '<meta property="og:site_name" content="Shop">'
		const { inert, code } = splitHeaderCode(`${search}\n${bing}\n${og}`)
		expect(inert).toContain('<meta name="google-site-verification" content="AbC-123_xyz">')
		expect(inert).toContain('<meta name="msvalidate.01" content="0123ABCD">')
		expect(inert).toContain('<meta property="og:site_name" content="Shop">')
		expect(code).toBe('')
	})

	it('keeps icons, canonical, alternates, the manifest, a title and a plain style', () => {
		const html = [
			'<link rel="icon" href="/favicon.png" sizes="32x32" type="image/png">',
			'<link rel="shortcut icon" href="/f.ico">',
			'<link rel="canonical" href="https://shop.example/">',
			'<link rel="alternate" hreflang="hi" href="/hi/">',
			'<link rel="manifest" href="/manifest.webmanifest">',
			'<title>Shop &amp; more</title>',
			'<style media="screen">.banner{color:red}</style>'
		].join('\n')
		const { inert, code } = splitHeaderCode(html)
		expect(code).toBe('')
		expect(inert.split('\n')).toHaveLength(7)
	})

	it('holds an event handler however it is written', () => {
		held('<link/onerror=alert(1) rel=stylesheet href=x>')
		held('<link rel=stylesheet href="x"onerror=alert(1)>')
		held('<link rel="icon" href="/f.png" onload="track()">')
		held('<meta name="x" content="y" onclick="1">')
	})

	it('holds a quoted ">" that would cut a tag short to a regular expression', () => {
		const html = '<meta content="a>b" onclick=1>'
		held(html)
		expect(splitHeaderCode(html).code).toBe(html)
	})

	it('holds tags that redirect or load something', () => {
		held('<meta http-equiv="refresh" content="0;url=https://tracker.example">')
		held('<meta http-equiv=refresh content=0>')
		held('<link rel="preload" as="script" href="https://tracker.example/t.js">')
		held('<link rel="preload" as="image" href="https://tracker.example/p.gif">')
		held('<link rel="import" href="https://tracker.example/x.html">')
		held('<link rel="stylesheet" href="https://tracker.example/s.css">')
		held('<link rel="prefetch" href="https://tracker.example/">')
		held('<link rel="icon" href="javascript:alert(1)">')
		held('<link rel="icon" href=" java\tscript:alert(1)">')
		held('<style>@import url(//tracker.example/s.css);</style>')
		held("<style>@import '//tracker.example/s.css';</style>")
		held('<style>body{background:url(https://tracker.example/p.gif)}</style>')
		held('<style>body{background:URL ( "//t.example/p" )}</style>')
		held('<style>body{background:image-set("//t.example/p.png" 1x)}</style>')
		held('<style>body{background:u\\72l(//t.example/p)}</style>')
		held('<style onload="x()">a{}</style>')
		held('<title id="t">Shop</title>')
	})

	it('never pulls a tag out of a script string or a comment', () => {
		const inScript = `<script>document.write('<meta name="x" content="y">')</script>`
		expect(splitHeaderCode(inScript)).toEqual({ inert: '', code: inScript })
		const inComment = '<!-- <meta name="google-site-verification" content="old"> -->'
		expect(splitHeaderCode(inComment)).toEqual({ inert: '', code: '' })
		const inNoscript = '<noscript><meta name="x" content="y"><img src="https://www.facebook.com/tr?id=1"></noscript>'
		expect(splitHeaderCode(inNoscript)).toEqual({ inert: '', code: inNoscript })
	})

	it('a tag inside another element stays with it', () => {
		const html = '<div><meta name="x" content="y"></div>'
		expect(splitHeaderCode(html)).toEqual({ inert: '', code: html })
	})

	it('holds everything it cannot read', () => {
		for (const html of [
			'<meta name="x" content="unclosed',
			'<script>never closed',
			'<!-- open comment <meta name=a content=b>',
			'<meta name=a content=b'
		]) {
			expect(tokenize(html), html).toBeNull()
			expect(splitHeaderCode(html), html).toEqual({ inert: '', code: html })
		}
	})

	it('holds the scripts and pixels around the verification tag, in order', () => {
		const pixel = `<script>fbq('init','1')</script>\n<noscript><img src="https://www.facebook.com/tr?id=1"></noscript>`
		const { inert, code } = splitHeaderCode(`<meta name="google-site-verification" content="abc">\n${pixel}`)
		expect(inert).toBe('<meta name="google-site-verification" content="abc">')
		expect(code).toBe(pixel)
	})

	it('writes attribute values escaped, never as the store typed them', () => {
		expect(inertOf(`<meta name="x" content='a"><script>1</script>'>`)).toBe('<meta name="x" content="a&quot;&gt;&lt;script&gt;1&lt;/script&gt;">')
	})

	it('decodes character references once and escapes once, so "&amp;" stays one "&"', () => {
		expect(inertOf('<link rel="canonical" href="https://shop.example/?a=1&amp;b=2">')).toBe(
			'<link rel="canonical" href="https://shop.example/?a=1&amp;b=2">'
		)
		expect(inertOf('<meta property="og:title" content="Tea &amp; Biscuits &#8212; &#x2014;">')).toBe(
			'<meta property="og:title" content="Tea &amp; Biscuits \u2014 \u2014">'
		)
		expect(inertOf('<title>Tea &amp; Biscuits</title>')).toBe('<title>Tea &amp; Biscuits</title>')
		// An unknown reference is text, and shown as written.
		expect(inertOf('<title>A &unknown; B</title>')).toBe('<title>A &amp;unknown; B</title>')
	})

	it('checks an address after decoding it', () => {
		held('<link rel="icon" href="&#106;avascript:alert(1)">')
		held('<link rel="canonical" href="javascript&#58;alert(1)">')
		held('<link rel="canonical" href="&#x6A;avascript:alert(1)">')
	})

	it('holds a style with src()', () => {
		held('<style>@font-face{font-family:x;src(//t.example/f.woff2)}</style>')
		held('<style>a{background:SRC ("//t.example/p")}</style>')
	})

	it('writes an icon or manifest only from the store itself', () => {
		expect(inertOf('<link rel="icon" href="/favicon.png">')).toContain('rel="icon"')
		expect(inertOf('<link rel="manifest" href="manifest.webmanifest">')).toContain('rel="manifest"')
		held('<link rel="icon" href="https://cdn.tracker.example/f.ico">')
		held('<link rel="shortcut icon" href="//cdn.tracker.example/f.ico">')
		held('<link rel="apple-touch-icon" href="https://cdn.tracker.example/t.png">')
		held('<link rel="manifest" href="https://other.example/m.json">')
		held('<link rel="icon" href="/\\other.example/f.ico">')
		// On the store's own address, absolute is fine when the address is known.
		expect(splitHeaderCode('<link rel="icon" href="https://shop.example/f.ico">', 'https://shop.example').inert).toContain('rel="icon"')
		expect(splitHeaderCode('<link rel="icon" href="https://shop.example.evil/f.ico">', 'https://shop.example').inert).toBe('')
		// The canonical address and alternates are not fetched, so another site is fine there.
		expect(inertOf('<link rel="alternate" hreflang="en" href="https://other.example/en/">')).toContain('rel="alternate"')
	})

	it('reads "<!-->" as an empty comment, as a browser does', () => {
		const html = '<!--> <script>track()</script>'
		const { inert, code } = splitHeaderCode(html)
		expect(inert).toBe('')
		expect(code).toBe('<script>track()</script>')
		expect(splitHeaderCode('<!---><meta name="a" content="b">').inert).toBe('<meta name="a" content="b">')
	})

	it('never takes a tag out of a script whose "<!--" moves its end', () => {
		const html = '<script><!--<script>//</script><meta name="a" content="b">'
		expect(splitHeaderCode(html)).toEqual({ inert: '', code: html })
	})
})
