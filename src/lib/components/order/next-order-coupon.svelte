<script lang="ts">
	import { Button } from '$lib/components/ui/button'
	import { formatPrice } from '$lib/utils/price'
	import { fade } from '$lib/motion'
	import { Check, Copy, Ticket } from '@lucide/svelte'

	/**
	 * The coupon an order earned for the buyer's next one (GoCommerce D492). Only a live one is shown:
	 * none earned, already used, or taken back by a cancel all render nothing.
	 */
	type NextOrderCoupon = {
		code: string
		percent: number | null
		amount: number | null
		minOrder: number | null
		expiresAt: string | null
		used: boolean
		active: boolean
	}
	let { coupon = null, currencyCode = '', class: klass = '' }: { coupon?: NextOrderCoupon | null; currencyCode?: string; class?: string } = $props()

	const live = $derived(!!coupon?.code && coupon.active && !coupon.used && (coupon.percent || coupon.amount))
	const value = $derived(coupon?.percent ? `${coupon.percent}% off` : coupon?.amount ? `${formatPrice(coupon.amount, currencyCode)} off` : '')
	const expires = $derived.by(() => {
		const d = coupon?.expiresAt ? new Date(coupon.expiresAt) : null
		return d && !isNaN(d.getTime()) ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''
	})

	let copied = $state(false)
	let timer: ReturnType<typeof setTimeout> | undefined

	async function copy() {
		try {
			await navigator.clipboard.writeText(coupon!.code)
			copied = true
			clearTimeout(timer)
			timer = setTimeout(() => (copied = false), 2000)
		} catch {
			copied = false
		}
	}
</script>

{#if live && coupon}
	<section
		class="rounded-md {klass} border border-primary/30 bg-primary/5 p-4 sm:p-6"
		aria-labelledby="next-order-coupon"
		data-testid="next-order-coupon"
		in:fade
	>
		<h3 id="next-order-coupon" class="flex items-center gap-2 font-semibold text-foreground">
			<Ticket class="size-4 shrink-0 text-primary" aria-hidden="true" />
			{value} your next order
		</h3>
		<div class="mt-3 flex flex-wrap items-center justify-between gap-3">
			<p
				class="font-mono min-w-0 break-all rounded border border-dashed border-primary/50 bg-background px-3 py-2 text-base font-semibold tracking-wide text-foreground"
			>
				{coupon.code}
			</p>
			<Button variant="outline" class="coupon-copy h-11 shrink-0 gap-2" onclick={copy} aria-label="Copy coupon code {coupon.code}">
				{#if copied}
					<span class="flex items-center gap-2" in:fade><Check class="size-4" aria-hidden="true" /> Copied</span>
				{:else}
					<span class="flex items-center gap-2" in:fade><Copy class="size-4" aria-hidden="true" /> Copy code</span>
				{/if}
			</Button>
		</div>
		{#if coupon.minOrder || expires}
			<p class="mt-3 text-sm text-muted-foreground">
				{#if coupon.minOrder}On orders of {formatPrice(coupon.minOrder, currencyCode)} or more.{/if}
				{#if expires}Use it by {expires}.{/if}
			</p>
		{/if}
		<p class="sr-only" role="status">{copied ? 'Code copied' : ''}</p>
	</section>
{/if}

<style>
	:global(.coupon-copy) {
		transition: transform var(--motion-fast, 150ms) ease;
	}
	@media (hover: hover) {
		:global(.coupon-copy:hover:not(:disabled)) {
			transform: translateY(-1px);
		}
	}
	:global(.coupon-copy:active:not(:disabled)) {
		transform: scale(0.97);
	}
	@media (prefers-reduced-motion: reduce) {
		:global(.coupon-copy:hover:not(:disabled)),
		:global(.coupon-copy:active:not(:disabled)) {
			transform: none;
		}
	}
</style>
