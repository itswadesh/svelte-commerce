<script lang="ts">
	import { page } from '$app/state'
	import { Check, Plus } from '@lucide/svelte'
	import LazyImg from '$lib/core/components/image/lazy-img.svelte'
	import Spinner from '$lib/components/common/spinner.svelte'
	import { getCartState } from '$lib/core/stores/index.js'
	import { productHref } from '$lib/product/href'
	import { madeToDesign } from '$lib/product/designable'
	import { formatPrice } from '$lib/utils/price'
	import { lookBuy, withChoice } from './look-buy.js'

	/**
	 * One piece of a look, as a row a thumb can work: its picture, name and price in plain view, a
	 * picker when it comes in more than one colour or size, and one Add button. The add goes
	 * through the same cart store as a product card's Quick add.
	 */
	let { product, uid }: { product: any; uid: string } = $props()

	const cart = getCartState()
	const buy = $derived(lookBuy(product))
	const currency = $derived(page?.data?.store?.currency?.code)
	const name = $derived(product?.title || product?.name || '')
	const href = $derived(productHref(product?.slug))
	const image = $derived(product?.thumbnail || product?.image_url || '')
	// A members-only shop keeps prices from a guest (GoCommerce D449): no add, the sign-in line instead.
	const hidden = $derived(product?.price === null)

	let choice = $state('')
	let status: 'idle' | 'adding' | 'added' | 'error' = $state('idle')
	let asked = $state(false)
	let picker: HTMLSelectElement | undefined = $state()
	let timer: ReturnType<typeof setTimeout> | undefined

	const chosen = $derived(buy.choices.find((c) => c.id === choice))
	const price = $derived(chosen?.price ?? buy.from)
	const ranged = $derived(!chosen && buy.choices.some((c) => c.price !== null && c.price !== buy.from))
	const mrp = $derived(Number(product?.mrp) > Number(price) ? Number(product.mrp) : 0)
	const pickerId = $derived(`${uid}-pick`)
	const hintId = $derived(`${uid}-hint`)

	function settle(next: typeof status, ms: number) {
		status = next
		clearTimeout(timer)
		timer = setTimeout(() => (status = 'idle'), ms)
	}

	async function add() {
		if (status === 'adding') return
		if (buy.mustChoose && !choice) {
			asked = true
			picker?.focus()
			return
		}
		if (chosen?.soldOut) return
		const item = withChoice(product, buy.mustChoose ? choice : null)
		status = 'adding'
		try {
			const ok = await cart?.addOrUpdate({ qty: 1, productId: item.id, variantId: item?.variants?.[0]?.id })
			settle(ok === false ? 'error' : 'added', ok === false ? 3000 : 1800)
		} catch {
			settle('error', 3000)
		}
	}
</script>

<li class="sli" class:sli--asked={asked && !choice}>
	<a class="sli__thumb" {href} tabindex="-1" aria-hidden="true" data-vt-product-media={image ? product?.slug : undefined}>
		{#if image}
			<LazyImg src={image} alt="" width={80} height={100} sizes="56px" class="sli__img" />
		{/if}
	</a>
	<div class="sli__body">
		<a class="sli__name" {href}>{name}</a>
		<p class="sli__price">
			{#if hidden}
				<span class="sli__now sli__now--muted">{formatPrice(null, currency)}</span>
			{:else if price !== null}
				{#if ranged}<span class="sli__from">From</span>{/if}
				<span class="sli__now">{formatPrice(price, currency)}</span>
				{#if mrp}<s class="sli__mrp">{formatPrice(mrp, currency)}</s>{/if}
			{/if}
		</p>
	</div>
	<div class="sli__act">
		{#if hidden}
			<a class="sli__add sli__add--ghost" {href}>View</a>
		{:else if madeToDesign(product)}
			<a class="sli__add" {href}>Design yours</a>
		{:else if buy.soldOut}
			<p class="sli__out">Out of stock</p>
		{:else}
			<div class="sli__buy">
				{#if buy.mustChoose}
					<label class="sr-only" for={pickerId}>{buy.prompt}: {name}</label>
					<select
						id={pickerId}
						class="sli__pick"
						bind:this={picker}
						bind:value={choice}
						aria-describedby={asked && !choice ? hintId : undefined}
						aria-invalid={asked && !choice ? 'true' : undefined}
					>
						<option value="" disabled>{buy.short}</option>
						{#each buy.choices as c (c.id)}
							<option value={c.id} disabled={c.soldOut}>{c.label}{c.soldOut ? ' (sold out)' : ''}</option>
						{/each}
					</select>
				{/if}
				<button
					type="button"
					class="sli__add"
					class:is-done={status === 'added'}
					aria-label={status === 'added' ? `Added ${name} to bag` : `Add ${name} to bag`}
					aria-busy={status === 'adding'}
					disabled={cart?.isUpdatingCart && status !== 'adding'}
					onclick={add}
				>
					{#if status === 'adding'}
						<Spinner label="Adding to bag" />
					{:else if status === 'added'}
						<Check class="sli__icon" aria-hidden="true" /><span>Added</span>
					{:else}
						<Plus class="sli__icon" aria-hidden="true" /><span>Add</span>
					{/if}
				</button>
			</div>
			<p class="sli__note" id={hintId} role="status">
				{#if asked && !choice}{buy.prompt.replace('Choose', 'Pick')} first{:else if status === 'error'}Could not add it. Please try again.{/if}
			</p>
		{/if}
	</div>
</li>

<style>
	.sli {
		display: grid;
		grid-template-columns: 3.5rem minmax(0, 1fr);
		gap: 0.625rem 0.75rem;
		align-items: center;
		padding: 0.75rem 0;
		border-top: 1px solid hsl(var(--border));
	}

	.sli__thumb {
		display: block;
		overflow: hidden;
		aspect-ratio: 4 / 5;
		border-radius: calc(var(--radius, 0.5rem) - 2px);
		background: hsl(var(--muted));
	}

	/* LazyImg draws its own box in the store's ratio; the thumbnail decides here (as .cart-thumb). */
	.sli__thumb > :global(div) {
		width: 100%;
		height: 100%;
	}

	.sli__thumb :global(.sli__img) {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.sli__body {
		display: flex;
		min-width: 0;
		flex-direction: column;
		gap: 0.25rem;
	}

	.sli__act {
		grid-column: 1 / -1;
	}

	.sli__name {
		display: -webkit-box;
		overflow: hidden;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		font-size: 0.875rem;
		font-weight: 500;
		line-height: 1.3;
		color: inherit;
		text-decoration: none;
	}

	.sli__name:hover {
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	.sli__name:focus-visible,
	.sli__add:focus-visible,
	.sli__pick:focus-visible {
		outline: 2px solid hsl(var(--ring, var(--primary)));
		outline-offset: 2px;
	}

	.sli__price {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 0.375rem;
		margin: 0;
	}

	.sli__from {
		font-size: 0.75rem;
		color: hsl(var(--muted-foreground));
	}

	.sli__now {
		font-size: 0.9375rem;
		font-weight: 700;
	}

	.sli__now--muted {
		font-size: 0.8125rem;
		font-weight: 500;
		color: hsl(var(--muted-foreground));
	}

	.sli__mrp {
		font-size: 0.75rem;
		color: hsl(var(--muted-foreground));
	}

	.sli__buy {
		display: flex;
		gap: 0.5rem;
	}

	.sli__pick {
		min-width: 0;
		flex: 1 1 auto;
		height: 2.75rem;
		padding: 0 0.625rem;
		border: 1px solid hsl(var(--input, var(--border)));
		border-radius: calc(var(--radius, 0.5rem) - 2px);
		background: hsl(var(--background));
		color: inherit;
		font-size: 0.875rem;
		transition: border-color var(--motion-fast, 150ms) var(--motion-ease, ease-out);
	}

	.sli__pick:hover {
		border-color: hsl(var(--foreground) / 0.5);
	}

	.sli--asked .sli__pick {
		border-color: hsl(var(--destructive));
		animation: sli-nudge 260ms var(--motion-ease, ease-out);
	}

	@keyframes sli-nudge {
		30% {
			transform: translateX(-3px);
		}
		60% {
			transform: translateX(3px);
		}
	}

	.sli__add {
		display: inline-flex;
		min-width: 5.5rem;
		height: 2.75rem;
		flex: none;
		align-items: center;
		justify-content: center;
		gap: 0.375rem;
		margin-inline-start: auto;
		padding: 0 1rem;
		border: 0;
		border-radius: calc(var(--radius, 0.5rem) - 2px);
		background: hsl(var(--primary));
		color: hsl(var(--primary-foreground));
		font-size: 0.875rem;
		font-weight: 600;
		text-decoration: none;
		cursor: pointer;
		transition:
			transform var(--motion-fast, 150ms) var(--motion-ease, ease-out),
			opacity var(--motion-fast, 150ms) var(--motion-ease, ease-out),
			background-color var(--motion-panel, 220ms) var(--motion-ease, ease-out);
	}

	.sli__buy:not(:has(.sli__pick)) .sli__add,
	.sli__act > .sli__add {
		width: 100%;
		flex: 1 1 auto;
		margin-inline-start: 0;
	}

	.sli__add:hover {
		opacity: 0.88;
	}

	.sli__add:active {
		transform: scale(0.96);
	}

	.sli__add:disabled {
		cursor: progress;
		opacity: 0.6;
	}

	.sli__add.is-done {
		background: hsl(var(--success, 142 71% 30%));
		color: hsl(var(--success-foreground, 0 0% 100%));
		animation: sli-pop 240ms var(--motion-ease, ease-out);
	}

	@keyframes sli-pop {
		from {
			transform: scale(0.92);
		}
	}

	.sli__add--ghost {
		border: 1px solid hsl(var(--border));
		background: transparent;
		color: inherit;
	}

	.sli__add :global(.sli__icon) {
		width: 1rem;
		height: 1rem;
	}

	.sli__out {
		margin: 0;
		font-size: 0.8125rem;
		font-weight: 600;
		color: hsl(var(--muted-foreground));
	}

	.sli__note {
		min-height: 0;
		margin: 0.375rem 0 0;
		font-size: 0.75rem;
		color: hsl(var(--destructive));
	}

	.sli__note:empty {
		display: none;
	}

	@media (prefers-reduced-motion: reduce) {
		.sli__add,
		.sli__pick {
			transition-property: opacity, background-color, border-color;
		}
		.sli__add:active {
			transform: none;
		}
		.sli--asked .sli__pick,
		.sli__add.is-done {
			animation: none;
		}
	}
</style>
