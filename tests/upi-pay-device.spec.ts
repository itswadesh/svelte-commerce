import { test, expect, type Page } from '@playwright/test'

// All In One Store, 16 Dec: "Pay with UPI app" did nothing in a browser. A computer has no app
// for upi://, so there the QR code and a line telling the shopper to scan it replace the button.
// T169: the apps then declined the one-tap link to the shop's personal UPI ID ("declined for
// security reasons"), so the button is offered only for a merchant link; a personal ID is paid
// by scanning, saving the QR code, or copying the UPI ID and the amount.
// The order is answered here as the engine would; only the device and the link differ.
const personal = 'upi://pay?pa=shop@upi&pn=Shop&am=500.00&cu=INR&tn=UPI-1'
const merchant = 'upi://pay?pa=shop@upi&pn=Shop&mc=5411&tr=UPI-1&am=500.00&cu=INR&tn=UPI-1'
const order = (url: string) => ({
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
		url,
		qr_svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>',
		vpa: 'shop@upi',
		payee: 'Shop'
	}
})

async function openOrder(page: Page, url = personal) {
	await page.route(/\/api\/orders\/UPI-1(\?|$)/, (r) => r.fulfill({ json: { data: order(url) } }))
	await page.goto('/order-tracking?order=UPI-1&key=k')
	await expect(page.getByTestId('upi-pay')).toBeVisible()
}

test.describe('Pay by UPI, by device', () => {
	test.describe('phone', () => {
		test.use({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true })
		test('a personal UPI ID gets the QR code and copy buttons, not the app button', async ({ page }) => {
			await openOrder(page)
			await expect(page.getByTestId('upi-qr')).toBeVisible()
			await expect(page.getByTestId('upi-app-button')).toHaveCount(0)
			await expect(page.getByTestId('upi-scan-hint')).toBeHidden()
			await expect(page.getByTestId('upi-vpa')).toHaveText('shop@upi')
			await expect(page.getByTestId('upi-note')).toHaveText('UPI-1')
			await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
			await page.getByTestId('upi-copy').click()
			await expect(page.getByTestId('upi-copy')).toContainText('Copied')
			expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('shop@upi')
			await page.getByTestId('upi-copy-amount').click()
			await expect(page.getByTestId('upi-copy-amount')).toContainText('Copied')
			expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('500.00')
			const download = page.waitForEvent('download')
			await page.getByTestId('upi-save-qr').click()
			expect((await download).suggestedFilename()).toBe('upi-UPI-1.png')
			await expect(page.getByTestId('upi-save-qr')).toContainText('saved')
			expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
		})

		test('a merchant UPI ID also gets the one-tap app button', async ({ page }) => {
			await openOrder(page, merchant)
			await expect(page.getByTestId('upi-app-button')).toBeVisible()
			await expect(page.getByTestId('upi-app-button')).toHaveAttribute('href', merchant)
			await expect(page.getByTestId('upi-qr')).toBeVisible()
		})
	})

	test.describe('computer', () => {
		test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false })
		test('shows the QR and the scan hint, not the app button, even for a merchant', async ({ page }) => {
			await openOrder(page, merchant)
			await expect(page.getByTestId('upi-qr')).toBeVisible()
			await expect(page.getByTestId('upi-scan-hint')).toBeVisible()
			await expect(page.getByTestId('upi-app-button')).toBeHidden()
		})
	})
})
