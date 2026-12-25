<script lang="ts">
	import { CircleAlert } from '@lucide/svelte'
	import { fly, isReducedMotion } from '$lib/motion'
	import { checkoutProblem } from '$lib/checkout/problem.svelte'

	// Why the last attempt to place the order failed, in the shopper's words (engine-error.ts). It
	// stays until the next attempt or another payment method, so the shopper can act on it.
	let box = $state<HTMLElement>()

	// The notice can be a screen away from the button that failed (the one-page checkout's Place
	// order sits under the summary on a phone), so it is brought into view.
	$effect(() => {
		if (checkoutProblem.message && box) box.scrollIntoView?.({ block: 'nearest', behavior: isReducedMotion() ? 'auto' : 'smooth' })
	})
</script>

<!-- role="alert" on the notice itself: a live region kept empty in the step's spaced stack would
     add a gap, and one hidden until now is not reliably announced. -->
{#if checkoutProblem.message}
	<div
		role="alert"
		bind:this={box}
		class="flex items-start gap-2 rounded-radius border border-destructive/40 bg-destructive/5 p-3 text-sm font-medium text-foreground"
		data-testid="checkout-problem"
		data-code={checkoutProblem.code || undefined}
		in:fly={{ y: -6 }}
	>
		<CircleAlert class="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
		<p>{checkoutProblem.message}</p>
	</div>
{/if}
