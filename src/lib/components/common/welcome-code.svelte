<script lang="ts">
	import { getUserState } from '$lib/core/stores/index.js'
	import { toast } from 'svelte-sonner'

	/**
	 * A new account's own sign-up coupon (GoCommerce D467). The engine hands it over once, on the
	 * sign-up that opened the account, and also sends it by email or text; this says it on screen,
	 * once per code, whichever way the shopper signed up.
	 */
	const userState = getUserState()
	const code = $derived(((userState as any)?.user?.welcomeCode as string | null | undefined) ?? '')

	$effect(() => {
		if (!code) return
		const key = `welcome-code-shown:${code}`
		try {
			if (sessionStorage.getItem(key)) return
			sessionStorage.setItem(key, '1')
		} catch {
			// Storage blocked: the toast may show twice in this tab, nothing worse.
		}
		toast.success(`Welcome! Your code for your first order: ${code}`, {
			description: 'It works once. We have sent it to you too.',
			duration: 15000,
			action: {
				label: 'Copy',
				onClick: () => navigator.clipboard?.writeText(code).catch(() => {})
			}
		})
	})
</script>
