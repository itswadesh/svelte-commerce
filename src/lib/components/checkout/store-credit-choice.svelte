<script lang="ts">
	// Store credit at checkout (GoCommerce D488), for a signed-in shopper who has some. The tick is
	// kept with the bag, which re-asks the quote, so the price summary shows what the engine takes:
	// at most the balance and what is left to pay.
	import { onMount } from 'svelte'
	import { page } from '$app/state'
	import { getCartState, getUserState } from '$lib/core/stores/index.js'
	import { cartService, userService } from '$lib/core/services/index.js'
	import { toast } from '@misiki/kitcommerce-core'
	import { Wallet } from '@lucide/svelte'
	import Spinner from '$lib/components/common/spinner.svelte'
	import { formatPrice } from '$lib/utils/price'

	const cartState = getCartState()
	const userState = getUserState()
	let balance = $state(0)
	let currency = $state('')
	let saving = $state(false)
	const checked = $derived(Number((cartState?.cart as any)?.storeCredit) > 0)

	onMount(async () => {
		if (!userState?.user) return
		try {
			const credit = await (userService as any).storeCredit?.()
			if (credit?.on) {
				balance = Number(credit.balance) || 0
				currency = credit.currency
			}
		} catch {
			// No balance read is no offer; checkout goes on without it.
		}
	})

	async function toggle(e: Event & { currentTarget: HTMLInputElement }) {
		const box = e.currentTarget
		const next = box.checked
		if (saving || !cartState?.cart?.id) return
		saving = true
		try {
			cartState.cart = await (cartService as any).updateCart2({ cartId: cartState.cart.id, storeCredit: next ? balance : 0 })
		} catch (err) {
			// Back to the bag's answer, so a failed save does not leave a false tick.
			box.checked = !next
			toast.error(err instanceof Error ? err.message : 'Could not save your choice. Please try again.')
		} finally {
			saving = false
		}
	}
</script>

{#if balance > 0}
	<label
		class="motion-press flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border bg-background p-3 transition-colors duration-fast ease-standard focus-within:ring-2 focus-within:ring-ring hover:border-primary sm:p-4 {checked
			? 'border-primary bg-primary/5'
			: 'border-border'}"
	>
		<input
			type="checkbox"
			class="mt-0.5 size-4 shrink-0 accent-[hsl(var(--primary))]"
			{checked}
			disabled={saving}
			onchange={toggle}
			data-testid="use-store-credit"
		/>
		<Wallet class="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
		<span class="min-w-0 flex-1 text-sm">
			<span class="block font-semibold text-foreground"
				>Use store credit ({formatPrice(balance, currency || page.data?.store?.currency?.code)} available)</span
			>
			<span class="block text-xs text-muted-foreground">What it pays is taken off your total.</span>
		</span>
		{#if saving}<Spinner label="Saving your choice" />{/if}
	</label>
{/if}
