<script lang="ts">
	import { Button } from '$lib/components/ui/button/index.js'
	import { goto } from '$app/navigation'
	import { page } from '$app/state'
	import { appendOneTimeCartId, cn } from '$lib/core/utils/index.js'

	let { step = 1 } = $props()
	// One-page checkout (GoCommerce D328): address and payment are one step, so every step's header has three.
	const onePage = $derived(!!page.data?.store?.plugins?.onePageCheckout?.active)
</script>

<!-- Shown on mobile too: it is the only step context and the only way back to cart/address there.
     Below sm only the current step keeps its label so all four steps still fit. -->
<div class="checkout-steps mb-3 sm:mb-8">
	<div class="flex items-center justify-center space-x-2 sm:space-x-4 md:space-x-8">
		<!-- Step 1: Cart -->
		<Button
			variant="plain"
			disabled={step === 1 || step === 4}
			onclick={() => goto(appendOneTimeCartId('/checkout/cart'))}
			class={cn(
				'flex h-auto items-center p-0 font-normal disabled:opacity-100 max-md:min-w-11 max-md:justify-center',
				step === 1 ? 'text-primary' : 'text-inherit'
			)}
		>
			<div
				class={cn(
					'checkout-step__dot flex size-6 items-center justify-center rounded-full border text-xs font-bold tracking-tight sm:size-7',
					step === 1 ? 'border-primary bg-primary text-primary-foreground' : 'border-border'
				)}
			>
				1
			</div>
			<span class="ml-2 text-xs font-bold {step === 1 ? '' : 'hidden sm:inline'}">Cart</span>
		</Button>

		<div class="checkout-step__rule h-px w-4 bg-border sm:w-8 md:w-16"></div>

		<!-- Step 2: Address -->
		<Button
			variant="plain"
			disabled={step === 1 || step === 4}
			onclick={() => goto(appendOneTimeCartId('/checkout/address'))}
			class={cn(
				'flex h-auto items-center p-0 font-normal hover:bg-transparent disabled:opacity-100 max-md:min-w-11 max-md:justify-center',
				step === 2 ? 'text-primary' : step === 1 ? 'text-muted-foreground hover:text-foreground' : 'text-inherit'
			)}
		>
			<div
				class={cn(
					'checkout-step__dot flex size-6 items-center justify-center rounded-full border text-xs font-bold tracking-tight sm:size-7',
					step === 2 ? 'border-primary bg-primary text-primary-foreground' : 'border-border'
				)}
			>
				2
			</div>
			<span class="ml-2 text-xs font-bold {step === 2 ? '' : 'hidden sm:inline'}">{onePage ? 'Checkout' : 'Address'}</span>
		</Button>

		{#if !onePage}
		<div class="checkout-step__rule h-px w-4 bg-border sm:w-8 md:w-16"></div>

		<!-- Step 3: Payment -->
		<Button
			variant="plain"
			disabled={true}
			class={cn(
				'flex h-auto items-center p-0 font-normal hover:bg-transparent disabled:opacity-100 max-md:min-w-11 max-md:justify-center',
				step === 3 ? 'text-primary' : 'text-muted-foreground'
			)}
		>
			<div
				class={cn(
					'checkout-step__dot flex size-6 items-center justify-center rounded-full border text-xs font-bold tracking-tight sm:size-7',
					step === 3 ? 'border-primary bg-primary text-primary-foreground' : 'border-border'
				)}
			>
				3
			</div>
			<span class="ml-2 text-xs font-bold {step === 3 ? '' : 'hidden sm:inline'}">Payment</span>
		</Button>
		{/if}

		<div class="checkout-step__rule h-px w-4 bg-border sm:w-8 md:w-16"></div>

		<!-- Step 4: Placed -->
		<Button
			variant="plain"
			disabled={true}
			class={cn(
				'flex h-auto items-center p-0 font-normal hover:bg-transparent disabled:opacity-100 max-md:min-w-11 max-md:justify-center',
				step === 4 ? 'text-primary' : 'text-muted-foreground'
			)}
		>
			<div
				class={cn(
					'checkout-step__dot flex size-6 items-center justify-center rounded-full border text-xs font-bold tracking-tight sm:size-7',
					step === 4 ? 'border-primary bg-primary text-primary-foreground' : 'border-border'
				)}
			>
				{onePage ? 3 : 4}
			</div>
			<span class="ml-2 text-xs font-bold {step === 4 ? '' : 'hidden sm:inline'}">Placed</span>
		</Button>
	</div>
</div>
