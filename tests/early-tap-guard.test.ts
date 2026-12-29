import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'

// Every form here is drawn by the server and submitted only by its page's script. Until that script
// runs, a tap submitted it the browser's way, a GET that put what was typed (a password, a phone,
// an address) in the address bar. tests/early-tap.spec.ts proves it on a running store for the pages
// a local engine can show; this keeps the guard on all of them, the ones behind a plugin included:
// method="post" on the form, and its fields inside a fieldset that stays disabled until onMount.
const guarded = [
	'src/routes/(www)/auth/signup/+page.svelte',
	'src/routes/(www)/auth/signup/store/+page.svelte',
	'src/routes/(www)/auth/signup/store/details/+page.svelte',
	'src/routes/(www)/auth/forgot-password/+page.svelte',
	'src/routes/(www)/auth/reset-password/+page.svelte',
	'src/routes/(www)/auth/join-as-vendor/+page.svelte',
	'src/routes/(my)/my/profile/+page.svelte',
	'src/routes/(my)/my/addresses/[id]/+page.svelte',
	'src/routes/(www)/profile/+page.svelte',
	'src/routes/(www)/order-tracking/+page.svelte',
	'src/routes/(www)/enquiry/old-gold/+page.svelte',
	'src/lib/components/common/newsletter.svelte',
	'src/lib/theme/default/DefaultHomepage.svelte',
	'src/lib/composer/sections/Newsletter.svelte',
	'src/lib/components/contact/contact-form.svelte'
]

// The end of the opening tag: the first `>` outside a `{…}` expression (an arrow handler has one).
function openingTag(form: string) {
	let depth = 0
	for (let i = 0; i < form.length; i++) {
		if (form[i] === '{') depth++
		else if (form[i] === '}') depth--
		else if (form[i] === '>' && depth === 0) return form.slice(0, i + 1)
	}
	throw new Error('unclosed <form> tag')
}

describe('forms tapped before the page loads', () => {
	for (const file of guarded) {
		it(file, () => {
			const source = readFileSync(file, 'utf8')
			const forms = [...source.matchAll(/<form\b[\s\S]*?<\/form>/g)].map((m) => m[0])
			expect(forms.length).toBeGreaterThan(0)
			for (const form of forms) {
				const tag = openingTag(form)
				expect(tag).toMatch(/\bmethod="post"/)
				// The fieldset opens straight after the form tag and closes straight before </form>. Its
				// data-early-tap marker is what app.css keeps from dimming while it waits.
				expect(form.slice(tag.length).trimStart()).toMatch(/^<fieldset\b[^>]*\bdata-early-tap\b[^>]*\bdisabled=\{!ready\}/)
				expect(form.slice(0, -'</form>'.length).trimEnd()).toMatch(/<\/fieldset>$/)
			}
			expect(source).toMatch(/let ready = \$state\(false\)/)
			expect(source).toMatch(/onMount\(\(\) => \(ready = true\)\)/)
		})
	}
})
