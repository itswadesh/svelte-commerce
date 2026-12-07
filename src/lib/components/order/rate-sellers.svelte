<script lang="ts">
	import { onMount } from 'svelte'
	import { Button } from '$lib/components/ui/button'
	import { Label } from '$lib/components/ui/label'
	import { Textarea } from '$lib/components/ui/textarea'
	import Spinner from '$lib/components/common/spinner.svelte'
	import { fade, slide } from '$lib/motion'
	import { reviewService } from '$lib/core/services/index.js'
	import { CheckCircle2, Star, Store } from '@lucide/svelte'

	/**
	 * "Rate the seller" on a delivered order (GoCommerce D452, connector 0.82). The engine lists the
	 * sellers on the order and says which can be rated: delivered, a real sale, not rated yet. Each
	 * is rated once, 1 to 5 stars and an optional comment. A store with seller ratings off answers
	 * null, and this renders nothing; so does an order not yet delivered, which is not asked about.
	 */
	type Seller = { id: string; slug: string; name: string; canRate: boolean; rating: number | null; comment: string }

	let { orderNo = '', delivered = false }: { orderNo?: string; delivered?: boolean } = $props()

	let sellers = $state<Seller[]>([])
	let stars = $state<Record<string, number>>({})
	let comments = $state<Record<string, string>>({})
	let busy = $state('')
	let errors = $state<Record<string, string>>({})
	let thanked = $state<Record<string, boolean>>({})

	const shown = $derived(sellers.filter((s) => s.canRate || s.rating))
	const LABELS = ['Poor', 'Fair', 'Good', 'Very good', 'Excellent']

	onMount(async () => {
		if (!delivered || !orderNo || typeof (reviewService as any)?.orderSellers !== 'function') return
		const got = await (reviewService as any).orderSellers(orderNo).catch(() => null)
		sellers = got?.sellers ?? []
	})

	async function rate(e: SubmitEvent, s: Seller) {
		e.preventDefault()
		if (busy) return
		const rating = stars[s.id] ?? 0
		if (!rating) return void (errors = { ...errors, [s.id]: 'Choose from 1 to 5 stars.' })
		busy = s.id
		errors = { ...errors, [s.id]: '' }
		const comment = (comments[s.id] ?? '').trim()
		try {
			await (reviewService as any).rateSeller({ orderNo, vendor: s.slug, rating, comment })
			sellers = sellers.map((x) => (x.id === s.id ? { ...x, canRate: false, rating, comment } : x))
			thanked = { ...thanked, [s.id]: true }
		} catch (err) {
			const { status, message } = (err ?? {}) as { status?: number; message?: string }
			errors = {
				...errors,
				[s.id]:
					status === 409 && /already/i.test(message ?? '')
						? `This order has already rated ${s.name}.`
						: status === 409
							? 'A seller can be rated once the order has been delivered.'
							: status === 429
								? 'Too many ratings from here. Please try again in a minute.'
								: message
									? message.charAt(0).toUpperCase() + message.slice(1)
									: 'Your rating could not be sent. Please try again.'
			}
		} finally {
			busy = ''
		}
	}
</script>

{#if shown.length}
	<section class="rounded-md border border-border bg-background p-4 text-left sm:p-6" aria-labelledby="rate-sellers-heading" data-testid="rate-sellers">
		<h2 id="rate-sellers-heading" class="flex items-center gap-2 text-base font-semibold text-foreground">
			<Store class="size-5 shrink-0 text-primary" aria-hidden="true" />
			{shown.length === 1 ? 'Rate the seller' : 'Rate the sellers'}
		</h2>
		<ul class="mt-3 divide-y divide-border">
			{#each shown as s (s.id)}
				<li class="py-3">
					{#if s.canRate}
						<form class="space-y-3" onsubmit={(e) => rate(e, s)} novalidate>
							<fieldset>
								<legend class="text-sm font-medium text-foreground">How was {s.name}?</legend>
								<div class="mt-2 flex items-center gap-1">
									{#each [1, 2, 3, 4, 5] as n}
										<label
											class="flex size-11 cursor-pointer items-center justify-center rounded-md transition-transform duration-150 hover:scale-110 active:scale-95 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring motion-reduce:transition-none motion-reduce:hover:scale-100 motion-reduce:active:scale-100"
										>
											<input
												type="radio"
												class="sr-only"
												name="stars-{s.id}"
												value={n}
												checked={stars[s.id] === n}
												onchange={() => (stars = { ...stars, [s.id]: n })}
											/>
											<span class="sr-only">{n} {n === 1 ? 'star' : 'stars'}, {LABELS[n - 1]}</span>
											<Star
												class="size-7 transition-colors duration-150 motion-reduce:transition-none {n <= (stars[s.id] ?? 0)
													? 'fill-warning text-warning'
													: 'fill-muted text-border-strong'}"
												aria-hidden="true"
											/>
										</label>
									{/each}
									{#if stars[s.id]}<span class="ml-2 text-sm text-muted-foreground" in:fade>{LABELS[stars[s.id] - 1]}</span>{/if}
								</div>
							</fieldset>
							<div class="space-y-2">
								<Label for="seller-comment-{s.id}">Anything to add? (optional)</Label>
								<Textarea id="seller-comment-{s.id}" rows={2} maxlength={500} bind:value={comments[s.id]} />
							</div>
							<Button
								type="submit"
								class="h-11 gap-2 transition-transform duration-150 active:scale-95 motion-reduce:transition-none motion-reduce:active:scale-100"
								disabled={!!busy}
								aria-busy={busy === s.id}
							>
								{#if busy === s.id}
									<span class="flex items-center gap-2" in:fade><Spinner label="Sending your rating" /> Sending…</span>
								{:else}
									<span in:fade>Send rating</span>
								{/if}
							</Button>
							{#if errors[s.id]}<p class="text-sm text-destructive" role="alert" in:fade>{errors[s.id]}</p>{/if}
						</form>
					{:else}
						<div in:slide>
							{#if thanked[s.id]}
								<p class="flex items-center gap-2 text-sm font-medium text-success" role="status">
									<CheckCircle2 class="size-4" aria-hidden="true" />Thank you for rating {s.name}.
								</p>
							{:else}
								<p class="text-sm font-medium text-foreground">{s.name}</p>
							{/if}
							<p class="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
								<span class="flex" aria-hidden="true">
									{#each [1, 2, 3, 4, 5] as n}
										<Star class="size-4 {n <= (s.rating ?? 0) ? 'fill-warning text-warning' : 'fill-muted text-border-strong'}" />
									{/each}
								</span>
								You rated {s.rating} out of 5
							</p>
							{#if s.comment}<p class="mt-1 whitespace-pre-wrap break-words text-sm text-foreground">{s.comment}</p>{/if}
						</div>
					{/if}
				</li>
			{/each}
		</ul>
	</section>
{/if}
