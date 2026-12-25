import { describe, it, expect } from 'vitest'
import { safeHtml } from '../src/lib/utils/safe-html'

// The footer's merchant HTML is cleaned while the page renders, on the server too, so its text is in
// the server's page (a refresh lower down used to shift the page when it arrived late). The merchant
// controls this HTML: whatever is dropped here must stay dropped.

describe('safeHtml', () => {
	it('is empty for no input', () => {
		expect(safeHtml('')).toBe('')
		expect(safeHtml(null)).toBe('')
		expect(safeHtml(undefined)).toBe('')
	})

	it('keeps plain text and the allowed formatting', () => {
		expect(safeHtml('Hand-made soap, since 1998.')).toBe('Hand-made soap, since 1998.')
		const kept =
			'<p class="lead">Hand-made <b>soap</b> and <strong>candles</strong></p><ul><li><em>Free</em> <i>gift</i> wrap</li></ul><h3>Visit</h3><div><span style="color: red">Open daily</span><br>9 to 5</div>'
		expect(safeHtml(kept)).toBe(kept)
		expect(
			safeHtml(
				'<a href="/about-us">About</a> <a href="https://wa.me/91">Chat</a> <a href="mailto:hi@example.com">Mail</a> <a href="tel:+911234">Call</a>'
			)
		).toBe(
			'<a href="/about-us">About</a> <a href="https://wa.me/91">Chat</a> <a href="mailto:hi@example.com">Mail</a> <a href="tel:+911234">Call</a>'
		)
	})

	it('keeps entities in text as written', () => {
		expect(safeHtml('Tea &amp; biscuits &copy; 2026')).toBe('Tea &amp; biscuits &copy; 2026')
	})

	it('strips script tags with their contents, in any case or shape', () => {
		expect(safeHtml('<p>Hi</p><script>alert(1)</script>')).toBe('<p>Hi</p>')
		expect(safeHtml('<SCRIPT src="//evil.example/x.js"></SCRIPT>ok')).toBe('ok')
		expect(safeHtml('<script>document.write("</p>")</script >after')).toBe('after')
		expect(safeHtml('<p>a<script>unterminated')).toBe('<p>a</p>')
		expect(safeHtml('<scr<script>ipt>alert(1)</script>')).not.toMatch(/<script/i)
		expect(safeHtml('<svg><script>alert(1)</script><path d="M0 0"/></svg>')).toBe('<svg><path d="M0 0"></path></svg>')
		expect(safeHtml('<style>body{display:none}</style><iframe src="https://evil.example"></iframe>x')).toBe('x')
	})

	it('strips every on* attribute, not only a few named ones', () => {
		expect(safeHtml('<p onclick="alert(1)" class="x">a</p>')).toBe('<p class="x">a</p>')
		expect(safeHtml('<b onpointerenter=alert(1)>a</b>')).toBe('<b>a</b>')
		expect(safeHtml('<div ONFOCUS="alert(1)" tabindex=0 autofocus>a</div>')).toBe('<div>a</div>')
		expect(safeHtml('<a href="/x"/onmouseover="alert(1)">a</a>')).toBe('<a href="/x">a</a>')
		expect(safeHtml('<svg onload="alert(1)"><circle onbegin="x" r="2"/></svg>')).toBe('<svg><circle r="2"></circle></svg>')
	})

	it('drops tags that are not formatting, with their contents', () => {
		expect(safeHtml('<img src=x onerror=alert(1)>text')).toBe('text')
		expect(safeHtml('<form action="/x"><input name="q"><button>Go</button></form>after')).toBe('after')
		expect(safeHtml('<object data="x"><object>inner</object>still</object>after')).toBe('after')
		expect(safeHtml('<svg><a href="javascript:alert(1)"><text>x</text></a><animate attributeName="href" to="javascript:alert(1)"/></svg>')).toBe(
			'<svg></svg>'
		)
	})

	it('drops a link that could run code, however it is spelt', () => {
		for (const href of [
			'javascript:alert(1)',
			'JavaScript:alert(1)',
			' javascript:alert(1)',
			'java\tscript:alert(1)',
			'jav&#x61;script:alert(1)',
			'jav&#97script:alert(1)',
			'javascript&colon;alert(1)',
			'data:text/html,<script>alert(1)</script>',
			'vbscript:x'
		]) {
			expect(safeHtml(`<a href="${href}">x</a>`), href).toBe('<a>x</a>')
		}
	})

	it('escapes what it writes back, so no value can open a tag or an attribute', () => {
		expect(safeHtml(`<p class='a" onclick="alert(1)'>x</p>`)).toBe('<p class="a&quot; onclick=&quot;alert(1)">x</p>')
		expect(safeHtml('<p class="&quot;><script>alert(1)</script>">x</p>')).toBe('<p class="&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;">x</p>')
		expect(safeHtml('1 < 2 > 0')).toBe('1 &lt; 2 &gt; 0')
		expect(safeHtml('<!-- <script>alert(1)</script> -->ok<!doctype html><?xml x?>')).toBe('ok')
	})

	it('drops styles that can run code', () => {
		expect(safeHtml('<span style="width: expression(alert(1))">x</span>')).toBe('<span>x</span>')
		expect(safeHtml('<span style="background: url(javascript:alert(1))">x</span>')).toBe('<span>x</span>')
	})

	it('gives a new-tab link no handle on the page', () => {
		expect(safeHtml('<a href="https://example.com" target="_blank">x</a>')).toBe(
			'<a href="https://example.com" target="_blank" rel="noopener noreferrer">x</a>'
		)
		expect(safeHtml('<a href="/x" target="javascript:alert(1)">x</a>')).toBe('<a href="/x">x</a>')
	})

	it('closes everything it opens, so the footer around it is never broken', () => {
		expect(safeHtml('<div><b>bold')).toBe('<div><b>bold</b></div>')
		expect(safeHtml('</div></footer>text')).toBe('text')
		expect(safeHtml('<p>one<p>two')).toBe('<p>one</p><p>two</p>')
		expect(safeHtml('<ul><li>a<li>b</ul>')).toBe('<ul><li>a</li><li>b</li></ul>')
		expect(safeHtml('<div><span>a</div>b')).toBe('<div><span>a</span></div>b')
	})

	it('reads back in a browser as exactly what it wrote', () => {
		const inputs = [
			'<p>one<p>two',
			'<div><b>bold',
			'<ul><li>a<li>b</ul>',
			'<svg viewBox="0 0 24 24"><path d="M0 0h24"/></svg>',
			'<p class="x">a &amp; b</p>'
		]
		for (const input of inputs) {
			const once = safeHtml(input)
			const el = document.createElement('div')
			el.innerHTML = once
			expect(safeHtml(el.innerHTML), input).toBe(safeHtml(once))
			expect(el.querySelectorAll('script,[onload],[onclick]').length).toBe(0)
		}
	})
})
