<script lang="ts">
	// Quick order (GoCommerce D484): item codes and quantities straight into the bag. A list pasted
	// into a code box ("SKU, 2" a line, or two spreadsheet columns) fills the rows. The engine adds
	// what it can and says why for the rest; added rows leave the form, refused ones stay with the
	// reason under them so the shopper can fix them and add again.
	import { getCartState } from '$lib/core/stores/index.js'
	import { cartService } from '$lib/core/services/index.js'
	import { Button } from '$lib/components/ui/button'
	import { Input } from '$lib/components/ui/input'
	import Spinner from '$lib/components/common/spinner.svelte'
	import { fly, slide } from '$lib/motion'
	import { Check, Plus, ShoppingBag, Trash2 } from '@lucide/svelte'
	import { MAX_QUICK_LINES, mergeLines, parseQuickOrder, problemText, skuKey, type LineProblem, type QuickLine } from '$lib/order/quick-order'

	type Row = { id: number; sku: string; qty: string; problem: string }

	const cartState = getCartState()
	const addLines = (cartService as any)?.addLines as ((a: { lines: QuickLine[] }) => Promise<{ cart: any; rejected: LineProblem[] }>) | undefined

	let nextId = 0
	const blank = (sku = '', qty = '1'): Row => ({ id: nextId++, sku, qty, problem: '' })
	let rows = $state<Row[]>([blank(), blank(), blank()])
	let busy = $state(false)
	let error = $state('')
	let added = $state<QuickLine[]>([])

	// A list pasted into a code box becomes rows, from that box on; a single code goes in as typed.
	function pasted(e: ClipboardEvent, i: number) {
		const text = (e.clipboardData?.getData('text') ?? '').trim()
		if (!/[\n,;\t]/.test(text)) return
		const lines = parseQuickOrder(text)
		if (!lines.length) return
		e.preventDefault()
		const rest = rows.slice(i + 1).filter((r) => r.sku.trim())
		rows = [...rows.slice(0, i), ...lines.map((l) => blank(l.sku, l.quantity ? String(l.quantity) : '')), ...rest]
	}

	function remove(id: number) {
		rows = rows.length > 1 ? rows.filter((r) => r.id !== id) : [blank()]
	}

	async function submit(e: SubmitEvent) {
		e.preventDefault()
		if (busy) return
		error = ''
		const lines = mergeLines(rows.map((r) => ({ sku: r.sku, quantity: Number(r.qty) })))
		if (!lines.length) {
			error = 'Type an item code (SKU) in the first box, then add it to your bag.'
			return
		}
		if (lines.length > MAX_QUICK_LINES) {
			error = `You can add ${MAX_QUICK_LINES} items at a time. Remove ${lines.length - MAX_QUICK_LINES} and add them next.`
			return
		}
		if (!addLines) {
			error = 'Quick order is not available in this shop.'
			return
		}
		busy = true
		try {
			const res = await addLines.call(cartService, { lines })
			if (cartState) cartState.cart = res.cart
			const refused = new Map((res.rejected ?? []).map((p) => [skuKey(p.sku), p]))
			added = lines.filter((l) => !refused.has(skuKey(l.sku)))
			const kept = rows
				.filter((r) => r.sku.trim() && refused.has(skuKey(r.sku)))
				.map((r) => ({ ...r, problem: problemText(refused.get(skuKey(r.sku))!) }))
			rows = kept.length ? kept : [blank()]
		} catch (err) {
			error = (err as { message?: string })?.message || 'We could not reach the shop. Check your connection and try again.'
		} finally {
			busy = false
		}
	}
</script>

<svelte:head>
	<title>Quick order</title>
</svelte:head>

<section class="mx-auto w-full max-w-2xl px-4 py-8 sm:py-12">
	<h1 class="page-heading">Quick order</h1>
	<p class="mt-2 text-sm text-muted-foreground">
		Type each item's code (SKU) and how many you want. To add a list, paste it into a code box, one item a line: <span
			class="whitespace-nowrap font-medium text-foreground">SKU, 2</span
		>.
	</p>

	<form class="mt-6 flex flex-col gap-3" onsubmit={submit} novalidate>
		<div class="grid grid-cols-[1fr_5rem_2.75rem] gap-2 text-sm font-medium text-foreground" aria-hidden="true">
			<span>Item code (SKU)</span>
			<span>Qty</span>
		</div>
		{#each rows as r, i (r.id)}
			<div in:fly={{ y: 8 }} out:slide>
				<div class="grid grid-cols-[1fr_5rem_2.75rem] items-center gap-2">
					<Input
						bind:value={r.sku}
						aria-label="Item code, row {i + 1}"
						aria-invalid={!!r.problem}
						aria-describedby={r.problem ? `qo-problem-${r.id}` : undefined}
						autocomplete="off"
						autocapitalize="characters"
						spellcheck={false}
						class="h-11"
						onpaste={(e: ClipboardEvent) => pasted(e, i)}
						oninput={() => (r.problem = '')}
					/>
					<Input
						bind:value={r.qty}
						type="number"
						min="1"
						step="1"
						inputmode="numeric"
						aria-label="Quantity, row {i + 1}"
						class="h-11"
						oninput={() => (r.problem = '')}
					/>
					<Button type="button" variant="ghost" class="h-11 w-11 px-0" aria-label="Remove row {i + 1}" onclick={() => remove(r.id)}>
						<Trash2 class="h-4 w-4" />
					</Button>
				</div>
				{#if r.problem}
					<p id="qo-problem-{r.id}" class="motion-rise mt-1 text-sm text-destructive" transition:slide>{r.problem}</p>
				{/if}
			</div>
		{/each}

		<div>
			<Button
				type="button"
				variant="ghost"
				class="h-11 gap-2 px-2"
				disabled={rows.length >= MAX_QUICK_LINES}
				onclick={() => (rows = [...rows, blank()])}
			>
				<Plus class="h-4 w-4" />
				Add a row
			</Button>
		</div>

		<div aria-live="polite">
			{#if error}
				<p class="motion-rise qo-shake text-sm text-destructive" role="alert">{error}</p>
			{/if}
		</div>

		<Button type="submit" class="h-11 w-full gap-2 sm:w-auto sm:self-start" disabled={busy} aria-busy={busy}>
			{#if busy}<Spinner />{:else}<ShoppingBag class="h-4 w-4" />{/if}
			Add to bag
		</Button>
	</form>

	<div aria-live="polite">
		{#if added.length}
			<div transition:slide class="mt-8 rounded-md border border-border bg-muted/30 p-4">
				<p class="flex items-center gap-2 font-medium text-foreground">
					<span class="motion-pop-in inline-flex h-6 w-6 items-center justify-center rounded-full bg-success/15 text-success">
						<Check class="h-4 w-4" />
					</span>
					Added to your bag
				</p>
				<ul class="mt-2 space-y-1 pl-8 text-sm text-muted-foreground">
					{#each added as l (skuKey(l.sku))}
						<li>{l.sku} × {l.quantity}</li>
					{/each}
				</ul>
				<Button href="/checkout/cart" variant="outline" class="mt-4 h-11 w-full gap-2 sm:w-auto">Go to your bag</Button>
			</div>
		{/if}
	</div>
</section>

<style>
	@media (prefers-reduced-motion: no-preference) {
		.qo-shake {
			animation:
				qo-shake 240ms var(--motion-ease, ease),
				motion-rise var(--motion-fast, 150ms) var(--motion-ease, ease) both;
		}
	}
	@keyframes qo-shake {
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
</style>
