import { describe, expect, it } from 'vitest'
import { fillOrderCode } from '../src/lib/store-scripts'

describe('fillOrderCode', () => {
	it('fills the order number, total and currency', () => {
		const html = `<script>goaffpro("{{order_number}}", {{ total }}, '{{currency}}', "{{order_id}}")</script>`
		expect(fillOrderCode(html, { orderNo: 'IG-1042', total: 1499, currency: 'inr' })).toBe(
			`<script>goaffpro("IG-1042", 1499.00, 'INR', "IG-1042")</script>`
		)
	})
	it('keeps a value from breaking out of a script string', () => {
		const out = fillOrderCode(`<script>t("{{order_number}}")</script>`, { orderNo: '1"</script><img src=x onerror=alert(1)>' })
		expect(out).toBe(`<script>t("1scriptimgsrcxonerroralert1")</script>`)
	})
	it('leaves a total it cannot read empty', () => {
		expect(fillOrderCode('{{total}}', { total: 'abc' })).toBe('')
	})
})
