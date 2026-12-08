<script lang="ts">
	import { Button } from '$lib/components/ui/button'
	import Spinner from '$lib/components/common/spinner.svelte'
	import { fade } from '$lib/motion'
	import { page } from '$app/state'
	import { orderService } from '$lib/core/services/index.js'
	import { formatPrice } from '$lib/utils/price'
	import { openPayment, type PaymentAnswer } from '$lib/checkout/place-order'

	/**
	 * An exchange for an item at another price (GoCommerce D489). A dearer one has a difference to pay
	 * by a deadline, paid here the way checkout takes a payment; a cheaper one has a difference the
	 * store refunds. At the same price neither is set and this renders nothing.
	 */
	type Request = {
		id: string
		payDifference?: number | null
		refundDifference?: number | null
		differenceStatus?: string | null
		differenceDueBy?: string | null
	}
	let { orderNo, request, currencyCode = '' }: { orderNo: string; request: Request; currencyCode?: string } = $props()

	const currency = $derived(currencyCode || page?.data?.store?.currency?.code || '')
	const pay = $derived(Number(request.payDifference) > 0 ? formatPrice(request.payDifference!, currency) : '')
	const refund = $derived(Number(request.refundDifference) > 0 ? formatPrice(request.refundDifference!, currency) : '')
	const dueBy = $derived.by(() => {
		const d = request.differenceDueBy ? new Date(request.differenceDueBy) : null
		return d && !isNaN(d.getTime()) ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''
	})
	const status = $derived(request.differenceStatus ?? '')

	let busy = $state(false)
	let error = $state('')
	let paidNow = $state(false)

	async function payNow() {
		if (busy) return
		busy = true
		error = ''
		try {
			const answer: PaymentAnswer = await (orderService as any).payExchangeDifference({
				orderNo,
				requestId: request.id,
				returnUrl: window.location.href
			})
			await openPayment(answer, { description: `Exchange on order #${orderNo}`, paid: () => (paidNow = true) })
		} catch (err) {
			error = (err as { message?: string })?.message || 'The payment did not open. Please try again.'
		} finally {
			busy = false
		}
	}
</script>

{#if pay}
	<div class="mt-2" data-testid="exchange-difference">
		{#if paidNow || status === 'paid'}
			<p class="font-medium text-success" role="status" in:fade>
				{paidNow ? `Thanks, your ${pay} payment is being confirmed.` : `You paid ${pay} more for this exchange.`}
			</p>
		{:else if status === 'due'}
			<p class="text-foreground">
				You pay <span class="font-semibold">{pay}</span> more for this exchange{dueBy ? `. Pay by ${dueBy}.` : '.'}
			</p>
			<Button class="exchange-pay mt-2 h-11 w-full gap-2 sm:w-auto" onclick={payNow} disabled={busy} aria-busy={busy} data-testid="exchange-pay">
				{#if busy}<Spinner />{/if}
				Pay {pay}
			</Button>
			{#if error}
				<p class="exchange-error mt-2 text-destructive" role="alert" in:fade>{error}</p>
			{/if}
		{:else if status === 'lapsed'}
			<p class="text-muted-foreground">The {pay} difference was not paid in time, so this exchange did not go ahead.</p>
		{/if}
	</div>
{:else if refund}
	<p class="mt-2 text-foreground" data-testid="exchange-difference">
		{#if status === 'refunded'}
			<span class="font-medium text-success">{refund} refunded.</span>
		{:else if status === 'refund_failed'}
			The {refund} refund did not go through. Please contact the store.
		{:else if status === 'awaiting_item'}
			{refund} will be refunded once the store has your item back.
		{:else}
			{refund} will be refunded.
		{/if}
	</p>
{/if}

<style>
	:global(.exchange-pay) {
		transition: transform var(--motion-fast, 150ms) ease;
	}
	@media (hover: hover) {
		:global(.exchange-pay:hover:not(:disabled)) {
			transform: translateY(-1px);
		}
	}
	:global(.exchange-pay:active:not(:disabled)) {
		transform: scale(0.97);
	}
	@media (prefers-reduced-motion: no-preference) {
		.exchange-error {
			animation: exchange-shake 250ms ease;
		}
	}
	@keyframes exchange-shake {
		0%,
		100% {
			transform: translateX(0);
		}
		25% {
			transform: translateX(-4px);
		}
		75% {
			transform: translateX(4px);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		:global(.exchange-pay:hover:not(:disabled)),
		:global(.exchange-pay:active:not(:disabled)) {
			transform: none;
		}
	}
</style>
