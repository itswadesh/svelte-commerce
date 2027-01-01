import { defineConfig, devices } from '@playwright/test'

// Specs that switch a store-wide setting another of them reads: both switch the phone's bar
// (pdp_sticky_buy) on and off. Side by side, one turns it off under the other, so they share a
// project that runs one test at a time, however many workers the run has.
const ONE_AT_A_TIME = ['**/pdp-single-cta.spec.ts', '**/buy-now.spec.ts']

export default defineConfig({
	testDir: './tests',
	// *.test.ts are vitest's (bun run test).
	testMatch: '**/*.spec.ts',
	timeout: 30 * 1000,
	expect: {
		timeout: 5000
	},
	fullyParallel: true,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 2 : 0,
	workers: process.env.CI ? 1 : undefined,
	reporter: 'html',
	use: {
		baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000',
		trace: 'on-first-retry',
		screenshot: 'only-on-failure'
	},
	projects: [
		{
			name: 'chromium',
			use: { ...devices['Desktop Chrome'] },
			testIgnore: ONE_AT_A_TIME
		},
		{
			name: 'chromium-one-at-a-time',
			use: { ...devices['Desktop Chrome'] },
			testMatch: ONE_AT_A_TIME,
			workers: 1
		}
	]
	// Disable webServer to avoid permission issues
	// Instead, run the dev server manually before testing
	// webServer: {
	//   command: 'bun run dev',
	//   url: 'http://localhost:3000',
	//   reuseExistingServer: true,
	//   stderr: 'pipe',
	//   stdout: 'pipe',
	//   timeout: 120000,
	// },
})
