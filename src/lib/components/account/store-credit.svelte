<script lang="ts">
	import { onMount } from 'svelte'
	import { page } from '$app/state'
	import { userService } from '$lib/core/services/index.js'
	import { formatPrice } from '$lib/utils/price'
	import { fade } from '$lib/motion'
	import { Wallet } from '@lucide/svelte'

	/**
	 * The shopper's store credit (GoCommerce D488): what they have, and each time it went up or down.
	 * Nothing shows while the store has it off, or when there has never been any.
	 */
	type Entry = { id: string; kind: string; amount: number; reason: string; orderNo: string | null; createdAt: string }
	type Credit = { on: boolean; balance: number; currency: string; entries: Entry[] }

	let credit = $state<Credit | null>(null)

	onMount(async () => {
		try {
			credit = (await (userService as any).storeCredit?.()) ?? null
		} catch {
			// No credit to show is the same as none: the rest of the account still works.
			credit = null
		}
	})

	const currency = $derived(credit?.currency || page?.data?.store?.currency?.code || '')
	const shown = $derived(!!credit?.on && (credit.balance > 0 || credit.entries.length > 0))

	const KIND: Record<string, string> = {
		issue: 'Added by the store',
		refund: 'Refund as store credit',
		release: 'Given back from a cancelled order',
		spend: 'Used on an order',
		adjust: 'Changed by the store'
	}
	const day = (at: string) => {
		const d = new Date(at)
		return isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
	}
	const signed = (amount: number) => (amount < 0 ? '−' : '+') + formatPrice(Math.abs(amount), currency)
</script>

{#if shown && credit}
	<section
		class="mb-12 rounded-md border border-border bg-card p-4 sm:p-6 md:p-8"
		aria-labelledby="store-credit-heading"
		data-testid="store-credit"
		in:fade
	>
		<div class="flex flex-wrap items-center justify-between gap-3">
			<h2 id="store-credit-heading" class="flex items-center gap-2 text-lg font-bold text-foreground">
				<Wallet class="size-5 text-primary" aria-hidden="true" /> Store credit
			</h2>
			<p class="text-2xl font-bold text-foreground" data-testid="store-credit-balance">{formatPrice(credit.balance, currency)}</p>
		</div>
		{#if credit.balance > 0}
			<p class="mt-1 text-sm text-muted-foreground">You can use it at checkout.</p>
		{/if}
		{#if credit.entries.length}
			<ul class="mt-4 divide-y divide-border border-t border-border">
				{#each credit.entries as e (e.id)}
					<li class="flex items-start justify-between gap-4 py-3 text-sm">
						<div class="min-w-0">
							<p class="break-words font-medium text-foreground">{e.reason || KIND[e.kind] || 'Store credit'}</p>
							<p class="text-xs text-muted-foreground">
								{day(e.createdAt)}{#if e.orderNo}{' · '}Order #{e.orderNo}{/if}
							</p>
						</div>
						<p class="shrink-0 font-semibold {e.amount < 0 ? 'text-foreground' : 'text-success'}">{signed(e.amount)}</p>
					</li>
				{/each}
			</ul>
		{/if}
	</section>
{/if}
