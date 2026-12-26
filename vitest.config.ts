import { defineConfig } from 'vitest/config'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { svelteTesting } from '@testing-library/svelte/vite'
import { resolve } from 'node:path'

export default defineConfig({
	// svelteTesting resolves Svelte's browser build, so a component can mount under jsdom.
	plugins: [svelte({ hot: false }), svelteTesting()],
	test: {
		environment: 'jsdom',
		setupFiles: ['./tests/test-setup.ts'],
		// *.spec.ts are Playwright's (bun run test:e2e).
		include: ['tests/**/*.test.{js,ts}'],
		exclude: ['node_modules', '.svelte-kit', 'src'],
		coverage: {
			provider: 'v8',
			reporter: ['text', 'json', 'html'],
			exclude: [
				'node_modules/',
				'.svelte-kit/',
				'src/app.html',
				'src/app.d.ts',
				'src/hooks.client.ts',
				'src/hooks.server.ts',
				'tests/',
				'**/*.d.ts',
				'**/*.config.*',
				'**/generated/**'
			]
		}
	},
	resolve: {
		alias: {
			$lib: resolve('./src/lib'),
			// Before $app, which would otherwise claim them for a folder that does not exist.
			'$app/state': resolve('./tests/stubs/app-state.ts'),
			'$app/environment': resolve('./tests/stubs/app-environment.ts'),
			'$app/navigation': resolve('./tests/stubs/app-navigation.ts'),
			'$app/server': resolve('./tests/stubs/app-server.ts'),
			$app: resolve('./src/app'),
			// Before $env, which would otherwise send it to a folder that does not exist.
			'$env/dynamic/public': resolve('./tests/stubs/env-dynamic-public.ts'),
			$env: resolve('./src/env'),
			// The connector namespace (svelte.config.js aliases the real one for the app).
			'kitcommerce.config': resolve('./tests/stubs/kitcommerce-config.ts')
		}
	}
})
