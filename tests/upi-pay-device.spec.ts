import { test, expect, type Page } from '@playwright/test'

// All In One Store, 16 Dec: "Pay with UPI app" did nothing in a browser. A computer has no app
// for upi://, so there the QR code and a line telling the shopper to scan it replace the button.
// The order is answered here as the engine would; only the device (touch or not) differs.
const order = {
	number: 'UPI-1',
	status: 'pending',
	payment_status: 'pending',
	payment_provider: 'upi',
	currency: 'INR',
	subtotal: 50000,
	total: 50000,
	email: 'a@example.com',
	line_items: [],
	upi: {
		url: 'upi://pay?pa=shop@upi&am=500.00&tn=UPI-1',
		qr_svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>',
		vpa: 'shop@upi',
		payee: 'Shop'
	}
}

async function openOrder(page: Page) {
	await page.route(/\/api\/orders\/UPI-1(\?|$)/, (r) => r.fulfill({ json: { data: order } }))
	await page.goto('/order-tracking?order=UPI-1&key=k')
	await expect(page.getByTestId('upi-pay')).toBeVisible()
}

test.describe('Pay by UPI, by device', () => {
	test.describe('phone', () => {
		test.use({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true })
		test('shows the app button, not the scan hint', async ({ page }) => {
			await openOrder(page)
			await expect(page.getByTestId('upi-app-button')).toBeVisible()
			await expect(page.getByTestId('upi-scan-hint')).toBeHidden()
			// An app that refuses the link: the ID is there to copy and pay by hand.
			await expect(page.getByTestId('upi-vpa')).toHaveText('shop@upi')
			await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
			await page.getByTestId('upi-copy').click()
			await expect(page.getByTestId('upi-copy')).toContainText('Copied')
			expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('shop@upi')
			await page.screenshot({ path: 'test-results/upi-phone-360.png' })
		})
	})

	test.describe('computer', () => {
		test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false })
		test('shows the QR and the scan hint, not the app button', async ({ page }) => {
			await openOrder(page)
			await expect(page.getByTestId('upi-qr')).toBeVisible()
			await expect(page.getByTestId('upi-scan-hint')).toBeVisible()
			await expect(page.getByTestId('upi-app-button')).toBeHidden()
			await page.screenshot({ path: 'test-results/upi-desktop-1440.png' })
		})
	})
})
