<script lang="ts">
	import { Button } from '$lib/components/ui/button'
	import { Label } from '$lib/components/ui/label'
	import { Textarea } from '$lib/components/ui/textarea'
	import Spinner from '$lib/components/common/spinner.svelte'
	import { fade, slide } from '$lib/motion'
	import { date } from '$lib/core/utils'
	import { orderService } from '$lib/core/services/index.js'
	import { Camera, CheckCircle2, RefreshCw, Undo2, X } from '@lucide/svelte'
	import ExchangeDifference from './exchange-difference.svelte'
	import ReturnProgress from './return-progress.svelte'

	/**
	 * Replacement requests (GoCommerce D335). In a store that takes them, a signed-in shopper asks from
	 * a delivered order, until the store's window closes: which items, what is wrong, and photos. The
	 * engine decides everything — the window, what can still be asked for, whether a photo is needed —
	 * and its refusal is a sentence worth showing as it is. This replaces the Litekart-era "Exchange or
	 * return" button, which read a field nothing sends and linked to a page that never existed.
	 *
	 * Where the store takes exchanges (D383, connector 0.57), the shopper can also ask for another size
	 * or colour of the same product. The engine lists, per line, only the variants that are in stock: at
	 * the same price, or also at another price where the store settles the difference (D489), which
	 * ExchangeDifference then shows on the request.
	 */
	type Request = {
		id: string
		kind: 'replacement' | 'return' | 'exchange'
		status: 'pending' | 'approved' | 'rejected'
		/** Connector 0.93 with GoCommerce D501: the reason chosen from the store's list. */
		policyReason?: string | null
		lines: { lineId: string; qty: number; title: string; exchangeLabel?: string | null }[]
		description: string
		photos: string[]
		rejectReason: string | null
		replacementOrderNo: string | null
		pickupStatus: string | null
		/** Connector 0.54: a return the store has recorded back. Absent on older connectors. */
		returned?: boolean
		/** Connector 0.91: an exchange at another price (D489), paid or refunded by the difference. */
		payDifference?: number | null
		refundDifference?: number | null
		differenceStatus?: string | null
		differenceDueBy?: string | null
		/** Connector 0.110 with GoCommerce D594: where the request has got to, and what was refunded since the return came back. */
		stage?: 'requested' | 'approved' | 'rejected' | 'received' | 'refunded' | null
		returnRefunded?: number | null
		createdAt: string
	}
	type Offer = {
		openUntil: string | null
		photoRequired: boolean
		replacementOnly: boolean
		maxPhotos: number
		requests: Request[]
		/** Connector 0.57: by line id, the sizes or colours it can be exchanged for. Absent on older connectors. */
		exchange?: Record<string, { variantId: string; label: string }[]>
		/** Connector 0.93 with GoCommerce D501: the store's reasons, one of which a request must name. Absent on older connectors. */
		reasons?: string[]
		/** Connector 0.110 with GoCommerce D594: what a return picks its reason from, the store's list or the engine's defaults. */
		returnReasons?: string[]
		/** Connector 0.114 with GoCommerce D602: the store takes returns only, so no replacement or exchange is offered. */
		returnsOnly?: boolean
	}
	type Line = { id: string; title: string; qty: number }
	let { order }: { order: { orderNo: string; currencyCode?: string; lineItems?: Line[]; replacement?: Offer | null } } = $props()

	const MAX_BYTES = 8 * 1024 * 1024
	const TYPES = ['image/jpeg', 'image/png', 'image/webp']
	const canAsk = typeof (orderService as any)?.requestReplacement === 'function'

	let requests = $state<Request[]>([])
	$effect.pre(() => {
		requests = order?.replacement?.requests ?? []
	})
	const offer = $derived(order?.replacement ?? null)

	// What each line can still be asked about: its quantity less what requests still standing asked for.
	const left = $derived.by(() => {
		const asked: Record<string, number> = {}
		for (const r of requests) {
			if (r.status === 'rejected') continue
			for (const l of r.lines) asked[l.lineId] = (asked[l.lineId] ?? 0) + l.qty
		}
		return (order?.lineItems ?? []).map((l) => ({ ...l, left: Math.max(0, l.qty - (asked[l.id] ?? 0)) }))
	})
	const open = $derived(canAsk && !!offer?.openUntil && left.some((l) => l.left > 0))
	// Returns only (D602) is the opposite of replacement only; were both somehow on, replacement only wins, as in the engine.
	const returnsOnly = $derived(!!offer?.returnsOnly && !offer?.replacementOnly)
	const swaps = $derived(returnsOnly ? {} : (offer?.exchange ?? {}))
	const canExchange = $derived(Object.keys(swaps).length > 0)
	// What this store lets a shopper ask for, in words: "a replacement, a return or an exchange".
	const asks = $derived.by(() => {
		if (returnsOnly) return 'a return'
		const all = ['a replacement', ...(offer?.replacementOnly ? [] : ['a return']), ...(canExchange ? ['an exchange'] : [])]
		return all.length > 1 ? `${all.slice(0, -1).join(', ')} or ${all[all.length - 1]}` : all[0]
	})
	const heading = $derived(asks.replace(/\b(a|an) /g, '').replace(/^./, (c) => c.toUpperCase()))

	let showing = $state(false)
	let chosen = $state<Record<string, number>>({})
	let kind = $state<'replacement' | 'return' | 'exchange'>('replacement')
	// The variant chosen for each line, when the shopper asks for an exchange.
	let swap = $state<Record<string, string>>({})
	const exchanging = $derived(kind === 'exchange')
	const returning = $derived(kind === 'return' && !offer?.replacementOnly)
	const photoNeeded = $derived(!!offer?.photoRequired && !exchanging)
	let description = $state('')
	let reason = $state('')
	// A return picks from the store's list or the engine's defaults (D594); anything else from the store's list.
	const reasons = $derived(returning && offer?.returnReasons?.length ? offer.returnReasons : (offer?.reasons ?? []))
	// A return that names its reason needs no note (D594).
	const noteOptional = $derived(returning && reasons.length > 0)
	let photos = $state<{ file: File; url: string }[]>([])
	let busy = $state(false)
	let error = $state('')
	let sentNow = $state('')

	function toggle(id: string, on: boolean) {
		const next = { ...chosen }
		if (on) next[id] = 1
		else delete next[id]
		chosen = next
	}

	function addPhotos(e: Event) {
		const input = e.currentTarget as HTMLInputElement
		error = ''
		for (const file of Array.from(input.files ?? [])) {
			if (photos.length >= (offer?.maxPhotos ?? 5)) {
				error = `You can add up to ${offer?.maxPhotos ?? 5} photos.`
				break
			}
			if (!TYPES.includes(file.type)) {
				error = 'Add photos as JPEG, PNG or WebP.'
				continue
			}
			if (file.size > MAX_BYTES) {
				error = 'Each photo can be at most 8 MB.'
				continue
			}
			photos = [...photos, { file, url: URL.createObjectURL(file) }]
		}
		input.value = ''
	}

	function removePhoto(i: number) {
		URL.revokeObjectURL(photos[i].url)
		photos = photos.filter((_, j) => j !== i)
	}

	async function submit(e: SubmitEvent) {
		e.preventDefault()
		if (busy) return
		// An exchange leaves out a line ticked earlier that has nothing to exchange for; its box shows unticked.
		const lines = Object.entries(chosen)
			.filter(([lineId]) => !exchanging || swaps[lineId]?.length)
			.map(([lineId, qty]) => ({ lineId, qty, ...(exchanging ? { variantId: swap[lineId] ?? swaps[lineId][0].variantId } : {}) }))
		if (!lines.length)
			return void (error = exchanging ? 'Choose the item to exchange.' : returning ? 'Choose the item to return.' : 'Choose the item that needs replacing.')
		// A reason picked for one kind and left behind on switching to another is not sent.
		const why = reasons.includes(reason) ? reason : ''
		if (reasons.length && !why) return void (error = 'Choose a reason.')
		if (!noteOptional && !description.trim())
			return void (error = exchanging ? 'Say why you would like to exchange it.' : returning ? 'Say why you are returning it.' : 'Describe what is wrong with the item.')
		if (photoNeeded && !photos.length) return void (error = 'Add at least one photo of the item.')
		busy = true
		error = ''
		try {
			const made = await (orderService as any).requestReplacement({
				orderNo: order.orderNo,
				lines,
				description,
				...(why ? { policyReason: why } : {}),
				photos: photos.map((p) => p.file),
				kind: returnsOnly ? 'return' : kind === 'return' && offer?.replacementOnly ? 'replacement' : kind,
			})
			requests = [made, ...requests]
			for (const p of photos) URL.revokeObjectURL(p.url)
			photos = []
			chosen = {}
			swap = {}
			description = ''
			reason = ''
			showing = false
			sentNow = made.status === 'approved' ? 'Your request is approved.' : 'Your request is sent. The store will look at it soon.'
		} catch (err) {
			error = (err as { message?: string })?.message || 'The request could not be sent. Please try again.'
		} finally {
			busy = false
		}
	}

	const STATUS: Record<string, { label: string; cls: string }> = {
		pending: { label: 'Waiting for the store', cls: 'bg-warning/10 text-warning ring-warning/20' },
		approved: { label: 'Approved', cls: 'bg-success/10 text-success ring-success/20' },
		rejected: { label: 'Not approved', cls: 'bg-muted text-muted-foreground ring-border' },
		received: { label: 'Item received', cls: 'bg-success/10 text-success ring-success/20' },
		refunded: { label: 'Refunded', cls: 'bg-success/10 text-success ring-success/20' },
	}
	// A return's chip follows the goods and the money (D594); every other request shows its status.
	const chip = (r: Request) => STATUS[(r.kind === 'return' && r.stage) || r.status] ?? STATUS[r.status]

	function outcome(r: Request) {
		if (r.status === 'rejected') return r.rejectReason ? `The store said: ${r.rejectReason}` : ''
		if (r.status !== 'approved') return ''
		// The engine moves no money on a return; the refund is the store's to make (D355), and the tracker says when it has.
		if (r.stage === 'refunded' && r.kind === 'return') return ''
		if (r.returned) return 'The store has your item back and will be in touch about any refund.'
		// A dearer exchange books no pickup and places no order until the difference is paid (D489).
		if (r.payDifference && r.differenceStatus !== 'paid') return ''
		const parts = []
		const what = r.kind === 'exchange' ? 'exchange' : 'replacement'
		// An exchange at another price says what it costs or returns below (D489), so it is not "at no cost".
		const cost = r.payDifference || r.refundDifference ? '.' : ', at no cost.'
		if (r.kind !== 'return') {
			parts.push(r.replacementOrderNo ? `Your ${what} is order ${r.replacementOrderNo}${cost}` : `Your ${what} order is being placed${cost}`)
		}
		parts.push(
			r.pickupStatus === 'booked' || r.pickupStatus === 'queued'
				? 'A courier will collect the item from your delivery address.'
				: 'The store will arrange to collect the item from your delivery address.',
		)
		return parts.join(' ')
	}
</script>

{#if offer && (open || requests.length)}
	<section class="rounded-md border border-border bg-background p-4 text-left sm:p-6" aria-labelledby="replacement-heading" data-testid="replacement-request">
		<div class="flex items-start gap-3">
			{#if returnsOnly}
				<Undo2 class="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
			{:else}
				<RefreshCw class="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
			{/if}
			<div class="min-w-0 flex-1">
				<h2 id="replacement-heading" class="text-base font-semibold text-foreground">
					{heading}
				</h2>
				{#if open}
					<p class="mt-1 text-sm text-muted-foreground">
						Item damaged{canExchange ? ', the wrong size' : ''} or not as ordered? You can ask for {asks} until {date(offer.openUntil ?? '')}.
					</p>
				{/if}
			</div>
		</div>

		{#if sentNow}
			<p class="mt-4 flex items-center gap-2 text-sm font-medium text-success" role="status" in:fade>
				<CheckCircle2 class="size-4" aria-hidden="true" />{sentNow}
			</p>
		{/if}

		{#if requests.length}
			<ul class="mt-4 space-y-3">
				{#each requests as r (r.id)}
					<li class="rounded-md border border-border p-3 text-sm" in:slide>
						<div class="flex flex-wrap items-center justify-between gap-2">
							<span class="font-medium text-foreground">{r.lines.map((l) => `${l.qty} × ${l.title}` + (l.exchangeLabel ? `, exchanged for ${l.exchangeLabel}` : '')).join('; ')}</span>
							<span class="rounded-full px-2 py-0.5 text-xs font-semibold ring-1 transition-colors duration-200 motion-reduce:transition-none {chip(r)?.cls}">{chip(r)?.label}</span>
						</div>
						{#if r.policyReason}<p class="mt-1 text-foreground">{r.policyReason}</p>{/if}
						{#if r.description}<p class="mt-1 break-words text-muted-foreground">{r.description}</p>{/if}
						{#if r.kind === 'return'}<ReturnProgress request={r} currencyCode={order.currencyCode} />{/if}
						{#if outcome(r)}<p class="mt-2 text-foreground">{outcome(r)}</p>{/if}
						{#if r.status !== 'rejected'}<ExchangeDifference orderNo={order.orderNo} request={r} currencyCode={order.currencyCode} />{/if}
					</li>
				{/each}
			</ul>
		{/if}

		{#if open}
			{#if !showing}
				<!-- Stacked at every width: at desktop this box sits in the order page's narrow side column. -->
				<div class="mt-4 flex flex-col gap-2" in:fade>
					{#if !offer.replacementOnly}
						<!-- D594: a return has its own button, so a shopper who wants their money back sees it at once. -->
						<Button
							class="h-12 w-full gap-2 transition-transform duration-150 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100"
							onclick={() => {
								kind = 'return'
								showing = true
								sentNow = ''
							}}
							data-testid="return-open"
						>
							<Undo2 class="h-4 w-4" aria-hidden="true" />
							Request a return
						</Button>
					{/if}
					{#if !returnsOnly}
						<Button
							variant="secondary"
							class="h-12 w-full gap-2 transition-transform duration-150 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100"
							onclick={() => {
								kind = 'replacement'
								showing = true
								sentNow = ''
							}}
							data-testid="replacement-open"
						>
							<RefreshCw class="h-4 w-4" aria-hidden="true" />
							{offer.replacementOnly ? `Ask for ${asks}` : canExchange ? 'Replace or exchange' : 'Ask for a replacement'}
						</Button>
					{/if}
				</div>
			{:else}
				<form class="mt-4 space-y-5" onsubmit={submit} transition:slide novalidate>
					<fieldset class="space-y-2">
						<legend class="mb-1 text-sm font-medium text-foreground">Which item?</legend>
						{#each left as l (l.id)}
							<div class="flex items-center gap-3 rounded-md border border-border p-3 transition-colors duration-150 has-[:checked]:border-primary motion-reduce:transition-none">
								<input
									id="replace-{l.id}"
									type="checkbox"
									class="size-5 accent-primary"
									disabled={l.left === 0 || (exchanging && !swaps[l.id]?.length)}
									checked={!!chosen[l.id] && !(exchanging && !swaps[l.id]?.length)}
									onchange={(e) => toggle(l.id, e.currentTarget.checked)}
								/>
								<label for="replace-{l.id}" class="min-w-0 flex-1 text-sm text-foreground" class:opacity-50={l.left === 0 || (exchanging && !swaps[l.id]?.length)}>
									{l.title}
									{#if l.left === 0}<span class="block text-xs text-muted-foreground">Already asked for</span>
									{:else if exchanging && !swaps[l.id]?.length}<span class="block text-xs text-muted-foreground">No other size or colour at this price is in stock</span>{/if}
								</label>
								{#if chosen[l.id] && l.left > 1}
									<select
										aria-label="How many of {l.title}"
										class="h-10 rounded-md border border-border bg-background px-2 text-sm"
										value={chosen[l.id]}
										onchange={(e) => (chosen = { ...chosen, [l.id]: Number(e.currentTarget.value) })}
									>
										{#each Array.from({ length: l.left }, (_, i) => i + 1) as n}<option value={n}>{n}</option>{/each}
									</select>
								{/if}
							</div>
							{#if exchanging && chosen[l.id] && swaps[l.id]?.length}
								<div class="ml-8 flex items-center gap-2 text-sm" transition:slide>
									<label for="swap-{l.id}" class="text-muted-foreground">Exchange for</label>
									<select
										id="swap-{l.id}"
										class="h-10 min-w-0 flex-1 rounded-md border border-border bg-background px-2 text-sm transition-colors duration-150 focus:border-primary motion-reduce:transition-none"
										value={swap[l.id] ?? swaps[l.id][0].variantId}
										onchange={(e) => (swap = { ...swap, [l.id]: e.currentTarget.value })}
										data-testid="exchange-choice"
									>
										{#each swaps[l.id] as v (v.variantId)}<option value={v.variantId}>{v.label}</option>{/each}
									</select>
								</div>
							{/if}
						{/each}
					</fieldset>

					{#if !returnsOnly && (!offer.replacementOnly || canExchange)}
						<fieldset class="space-y-2">
							<legend class="mb-1 text-sm font-medium text-foreground">What would you like?</legend>
							<div class="flex flex-wrap gap-4 text-sm">
								<label class="flex items-center gap-2"><input type="radio" name="kind" value="replacement" bind:group={kind} class="size-4 accent-primary" /> A replacement</label>
								{#if !offer.replacementOnly}
									<label class="flex items-center gap-2"><input type="radio" name="kind" value="return" bind:group={kind} class="size-4 accent-primary" /> Return it</label>
								{/if}
								{#if canExchange}
									<label class="flex items-center gap-2"><input type="radio" name="kind" value="exchange" bind:group={kind} class="size-4 accent-primary" data-testid="kind-exchange" /> Another size or colour</label>
								{/if}
							</div>
							{#if exchanging}
								<p class="text-xs text-muted-foreground" in:fade>Only sizes and colours in stock are shown.</p>
							{/if}
						</fieldset>
					{/if}

					{#if reasons.length}
						<div class="space-y-2" in:fade>
							<Label for="replace-reason">Reason</Label>
							<select
								id="replace-reason"
								class="h-12 w-full rounded-md border border-border bg-background px-3 text-sm transition-colors duration-150 focus:border-primary motion-reduce:transition-none"
								bind:value={reason}
								required
								data-testid="replacement-reason"
							>
								<option value="" disabled>Choose a reason</option>
								{#each reasons as r (r)}<option value={r}>{r}</option>{/each}
							</select>
						</div>
					{/if}

					<div class="space-y-2">
						<Label for="replace-description">
							{exchanging ? 'Why would you like to exchange it?' : noteOptional ? 'Anything else? (optional)' : returning ? 'Why are you returning it?' : 'What is wrong with it?'}
						</Label>
						<Textarea
							id="replace-description"
							bind:value={description}
							rows={returning ? 3 : 4}
							maxlength={2000}
							placeholder={exchanging
								? 'For example: it is a size too small.'
								: returning
									? 'For example: the colour is darker than in the photos.'
									: 'For example: the glass arrived cracked along one side.'}
						/>
					</div>

					<div class="space-y-2">
						<span class="block text-sm font-medium text-foreground">
							Photos {photoNeeded ? '(at least one)' : '(optional)'}
						</span>
						{#if photos.length}
							<div class="flex flex-wrap gap-2">
								{#each photos as p, i (p.url)}
									<div class="relative" in:fade>
										<img src={p.url} alt="Photo {i + 1} you added" class="size-20 rounded-md border border-border object-cover" />
										<button
											type="button"
											class="absolute -right-2 -top-2 flex size-7 items-center justify-center rounded-full bg-foreground text-background transition-transform duration-150 hover:scale-110 active:scale-95 motion-reduce:transition-none motion-reduce:hover:scale-100"
											aria-label="Remove photo {i + 1}"
											onclick={() => removePhoto(i)}
										>
											<X class="size-4" aria-hidden="true" />
										</button>
									</div>
								{/each}
							</div>
						{/if}
						{#if photos.length < offer.maxPhotos}
							<label
								class="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-border text-sm font-medium text-foreground transition-colors duration-150 hover:bg-muted/40 focus-within:ring-2 focus-within:ring-primary motion-reduce:transition-none"
							>
								<Camera class="size-4" aria-hidden="true" />
								Add photos
								<input type="file" accept="image/jpeg,image/png,image/webp" multiple class="sr-only" onchange={addPhotos} data-testid="replacement-photos" />
							</label>
						{/if}
						<p class="text-xs text-muted-foreground">Up to {offer.maxPhotos} photos, JPEG, PNG or WebP, 8 MB each.</p>
					</div>

					{#if error}
						<p class="text-sm text-destructive" role="alert" in:fade>{error}</p>
					{/if}

					<div class="flex flex-col gap-2 sm:flex-row">
						<Button type="submit" class="h-12 flex-1 gap-2 transition-transform duration-150 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100" disabled={busy} data-testid="replacement-submit">
							{#if busy}<Spinner />{/if}
							Send request
						</Button>
						<Button type="button" variant="ghost" class="h-12" disabled={busy} onclick={() => ((showing = false), (error = ''))}>Cancel</Button>
					</div>
				</form>
			{/if}
		{/if}
	</section>
{/if}
