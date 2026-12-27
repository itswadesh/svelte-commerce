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
			'<link rel="shortcut icon" href="https://cdn.example/f.ico">',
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
})
