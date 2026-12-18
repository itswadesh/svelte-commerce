<script lang="ts">
	import { formatPrice } from '$lib/utils/price'
	import { Check, X } from '@lucide/svelte'

	/**
	 * Where a return request has got to (GoCommerce D594): requested, approved, received and refunded,
	 * or turned down. The engine sends `stage`; on an older connector it is read from the status and
	 * whether the store recorded the item back. The refund is the store's to make from the order: this
	 * only shows what the engine read from the order's refunds.
	 *
	 * The steps run across in a wide box and down in a narrow one, such as the order page's side column
	 * at desktop widths, where four labels side by side would run into each other.
	 */
	type Request = {
		status: 'pending' | 'approved' | 'rejected'
		stage?: 'requested' | 'approved' | 'rejected' | 'received' | 'refunded' | null
		returned?: boolean
		returnRefunded?: number | null
	}
	let { request, currencyCode = '' }: { request: Request; currencyCode?: string } = $props()

	const STEPS = [
		{ key: 'requested', label: 'Requested' },
		{ key: 'approved', label: 'Approved' },
		{ key: 'received', label: 'Received' },
		{ key: 'refunded', label: 'Refunded' }
	] as const

	const stage = $derived(
		request.stage ||
			(request.status === 'pending' ? 'requested' : request.status === 'rejected' ? 'rejected' : request.returned ? 'received' : 'approved')
	)
	const rejected = $derived(stage === 'rejected')
	// A rejected return stopped after it was asked for, at the second step.
	const at = $derived(rejected ? 1 : Math.max(0, STEPS.findIndex((s) => s.key === stage)))
	const refunded = $derived(Number(request.returnRefunded) > 0 ? formatPrice(request.returnRefunded!, currencyCode) : '')
</script>

<div class="rp mt-3">
	<ol class="rp-steps" aria-label="Return progress" data-testid="return-progress">
		{#each STEPS as s, i (s.key)}
			{@const stopped = rejected && i === 1}
			{@const done = !stopped && i <= at && !(rejected && i > 1)}
			<li class="rp-step" aria-current={i === at ? 'step' : undefined} data-done={done ? '' : undefined}>
				<span class="rp-line rp-line-before {i === 0 ? 'invisible' : done || stopped ? 'bg-primary' : 'bg-border'}" aria-hidden="true"></span>
				<span
					class="rp-dot flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ring-1 transition-[background-color,color,transform] duration-300 motion-reduce:transition-none
						{stopped
						? 'bg-muted text-muted-foreground ring-border'
						: done
							? 'bg-primary text-primary-foreground ring-primary'
							: 'bg-background text-muted-foreground ring-border'}
						{i === at ? 'scale-110 motion-reduce:scale-100' : ''}"
					aria-hidden="true"
				>
					{#if stopped}<X class="size-3.5" />{:else if done}<Check class="size-3.5" />{:else}{i + 1}{/if}
				</span>
				<span class="rp-line rp-line-after {i === STEPS.length - 1 ? 'invisible' : i < at && !rejected ? 'bg-primary' : 'bg-border'}" aria-hidden="true"></span>
				<span class="rp-label text-xs {i === at ? 'font-semibold text-foreground' : 'text-muted-foreground'}">
					{stopped ? 'Not approved' : s.label}
				</span>
			</li>
		{/each}
	</ol>
</div>
{#if stage === 'refunded' && refunded}
	<p class="mt-2 text-foreground">The store has refunded {refunded} on this order.</p>
{/if}

<style>
	.rp {
		container-type: inline-size;
	}
	/* Narrow: one step a row, the dot then its label. */
	.rp-steps {
		display: grid;
		gap: 0.5rem;
	}
	.rp-step {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-width: 0;
	}
	.rp-line {
		display: none;
		height: 2px;
		flex: 1 1 0%;
		transition: background-color 300ms;
	}
	/* Wide: four across, joined by a line, labels under the dots. */
	@container (min-width: 16rem) {
		.rp-steps {
			grid-template-columns: repeat(4, minmax(0, 1fr));
			/* No gap between steps, so each step's lines meet the next one's. */
			gap: 0;
		}
		.rp-step {
			display: grid;
			grid-template-columns: 1fr auto 1fr;
			row-gap: 0.25rem;
			text-align: center;
		}
		.rp-line {
			display: block;
			align-self: center;
		}
		.rp-label {
			grid-column: 1 / -1;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.rp-line {
			transition: none;
		}
	}
</style>
