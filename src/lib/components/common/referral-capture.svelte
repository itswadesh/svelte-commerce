<script lang="ts">
	import { onMount } from 'svelte'
	import { page } from '$app/state'
	import { getCartState } from '$lib/core/stores/index.js'

	/**
	 * A friend's referral link (GoCommerce D468): ?refer=<code> on any page. The code is kept in
	 * this browser and put on the bag once it has something in it and no other code; the engine
	 * then judges it like any code, and refuses it at checkout on anything but a first order.
	 */
	const KEY = 'referral_code'
	const cartState = getCartState()

	onMount(() => {
		const code = page.url.searchParams.get('refer')?.trim()
		if (!code || !/^[A-Za-z0-9]{1,20}$/.test(code)) return
		try {
			localStorage.setItem(KEY, code)
		} catch {
			// Blocked storage: the friend can still type the code.
		}
	})

	$effect(() => {
		const cart = cartState?.cart
		if (!cart?.lineItems?.length || cart.couponCode) return
		let code: string | null = null
		try {
			code = localStorage.getItem(KEY)
			if (code) localStorage.removeItem(KEY)
		} catch {
			return
		}
		if (code) cartState?.applyCoupon(code)?.catch?.(() => {})
	})
</script>
