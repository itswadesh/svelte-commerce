<script lang="ts">
	import { onMount } from 'svelte'
	import { X, Volume2, VolumeX, ShoppingBag, Check } from '@lucide/svelte'
	import { page } from '$app/state'
	import * as Drawer from '$lib/components/ui/drawer'
	import { Button } from '$lib/components/ui/button'
	import { slideVideo } from '$lib/actions/slide-video'
	import { dialog } from '$lib/actions/dialog'
	import { getCartState } from '$lib/core/stores/index.js'
	import { formatPrice } from '$lib/utils/price'
	import { sizeChoices, sizeOptionOf } from '$lib/product/size-choice.svelte'
	import { cartDrawerHold } from '$lib/components/nav/cart-drawer-hold.svelte'

	/**
	 * Shop the video full screen (GoCommerce D503), the way reels play: one video fills the screen,
	 * a swipe up brings the next, and the one in view plays while the rest wait. Each carries its
	 * product: the name (a link to its page), the price and Add to bag, which asks for a size first
	 * when the product has sizes. A video starts muted; the speaker turns the sound on for that one,
	 * and moving to another mutes it again. Escape, the close button and a phone's back button close.
	 */
	let { products, start = 0, onclose }: { products: any[]; start?: number; onclose: () => void } = $props()

	const cartState = getCartState()
	const currency = $derived(page?.data?.store?.currency?.code)
	let list: HTMLElement | undefined = $state()
	let active = $state(start)
	let soundOn = $state(-1)
	$effect(() => {
		if (soundOn !== -1 && soundOn !== active) soundOn = -1
	})

	const still = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

	/** The lowest price among the product's variants, as its card shows it. */
	const priceOf = (p: any) => {
		const prices = (Array.isArray(p?.variants) ? p.variants : []).map((v: any) => Number(v?.price)).filter((n: number) => Number.isFinite(n) && n > 0)
		return prices.length ? Math.min(...prices) : p?.price
	}

	onMount(() => {
		list?.children[start]?.scrollIntoView({ block: 'start' })
		// The reel that fills most of the screen is the one playing.
		const observer = new IntersectionObserver(
			(entries) => {
				for (const e of entries) if (e.isIntersecting) active = Number((e.target as HTMLElement).dataset.index)
			},
			{ root: list, threshold: 0.6 }
		)
		for (const el of Array.from(list?.children ?? [])) observer.observe(el)
		// A phone's back button closes the viewer rather than leaving the page, as the gallery does.
		history.pushState({ ...history.state, reels: true }, '', location.href)
		// Only when its own entry is gone: the size sheet adds one of its own and takes it back on closing.
		const onPop = () => !history.state?.reels && onclose()
		addEventListener('popstate', onPop)
		const overflow = document.body.style.overflow
		document.body.style.overflow = 'hidden'
		// Adding here says so in place; the bag drawer would open behind the viewer and take the focus.
		cartDrawerHold.count++
		return () => {
			cartDrawerHold.count--
			observer.disconnect()
			removeEventListener('popstate', onPop)
			document.body.style.overflow = overflow
		}
	})

	function close() {
		if (history.state?.reels) history.back()
		else onclose()
	}

	function go(step: number) {
		const next = Math.max(0, Math.min(products.length - 1, active + step))
		list?.children[next]?.scrollIntoView({ block: 'start', behavior: still() ? 'auto' : 'smooth' })
	}

	function onKeydown(e: KeyboardEvent) {
		if (e.key === 'ArrowDown' || e.key === 'PageDown') go(1)
		else if (e.key === 'ArrowUp' || e.key === 'PageUp') go(-1)
		else return
		e.preventDefault()
	}

	// Add to bag: straight in for a product with one size, through the size sheet otherwise.
	// The reel whose sizes the sheet offers, kept while it closes; and whether it is open.
	let sheetFor = $state(-1)
	let sheetOpen = $state(false)
	let adding = $state(-1)
	let added = $state(-1)
	let failed = $state(-1)
	// The reels added from, for a View bag link under their button.
	let inBag = $state(new Set<number>())
	const sheetProduct = $derived(sheetFor >= 0 ? products[sheetFor] : null)
	const sheetSizes = $derived(sheetProduct ? sizeChoices(sheetProduct, null) : [])

	// The sheet sits outside the viewer, so closing it hands focus back to the reel's Add to bag:
	// otherwise Escape and the arrow keys stop reaching the viewer.
	// After its close (a short slide), as the drawer otherwise leaves the focus on the page behind.
	function closeSheet() {
		const i = sheetFor
		sheetOpen = false
		setTimeout(() => list?.querySelector<HTMLElement>(`[data-index="${i}"] [data-testid="reel-add"]`)?.focus(), 350)
	}

	async function add(i: number, variant?: any) {
		// aria-disabled rather than disabled while it adds: a disabled button cannot take the focus
		// the size sheet hands back.
		if (adding === i) return
		const p = products[i]
		if (!variant) {
			if (sizeOptionOf(p)) {
				sheetFor = i
				sheetOpen = true
				return
			}
			variant = p?.variants?.[0]
		}
		if (sheetOpen) closeSheet()
		adding = i
		failed = -1
		try {
			await cartState?.addOrUpdate({ qty: 1, productId: p.id, variantId: variant?.id })
			added = i
			inBag = new Set(inBag).add(i)
			setTimeout(() => added === i && (added = -1), 2000)
		} catch {
			failed = i
		} finally {
			adding = -1
		}
	}
</script>

<div
	class="reels fixed inset-0 bg-black text-white"
	role="dialog"
	aria-modal="true"
	aria-label="Shop the video"
	tabindex="-1"
	use:dialog={close}
	onkeydown={onKeydown}
>
	<ul class="reels__list h-full snap-y snap-mandatory overflow-y-auto overscroll-contain" bind:this={list} data-testid="reels-list">
		{#each products as p, i (p.id)}
			<li class="relative flex h-[100dvh] snap-start snap-always justify-center" data-index={i}>
				<div class="relative h-full w-full max-w-[calc(100dvh*9/16)] overflow-hidden">
					<video
						class="absolute inset-0 h-full w-full object-cover"
						poster={p.thumbnail || p.image_url || undefined}
						muted
						playsinline
						preload={i === active ? 'auto' : Math.abs(i - active) === 1 ? 'metadata' : 'none'}
						use:slideVideo={{ active: i === active, sound: soundOn === i }}
					>
						<source src={p.videos[0]} />
					</video>

					<button
						type="button"
						class="reels__icon absolute left-3 top-[max(0.75rem,env(safe-area-inset-top))] z-10"
						aria-label={soundOn === i ? 'Mute video' : 'Unmute video'}
						aria-pressed={soundOn === i}
						data-testid="reel-sound"
						onclick={() => (soundOn = soundOn === i ? -1 : i)}
					>
						{#if soundOn === i}<Volume2 class="size-5" aria-hidden="true" />{:else}<VolumeX class="size-5" aria-hidden="true" />{/if}
					</button>

					<!-- The product, over the foot of the video as a reel's caption sits. -->
					<div class="reels__card absolute inset-x-0 bottom-0 z-10 px-4 pt-28">
						<a class="block text-base font-semibold leading-snug underline-offset-2 hover:underline" href="/products/{p.slug}">{p.title || p.name}</a>
						<p class="mt-1 text-sm text-white/85">{formatPrice(priceOf(p), currency)}</p>
						<Button
							class="reels__add mt-3 h-11 w-full bg-white text-sm font-semibold text-black hover:bg-white/90"
							aria-disabled={adding === i}
							data-testid="reel-add"
							onclick={() => add(i)}
						>
							{#if added === i}
								<Check class="size-4" aria-hidden="true" /> Added to bag
							{:else}
								<ShoppingBag class="size-4" aria-hidden="true" /> Add to bag
							{/if}
						</Button>
						<p class="min-h-5 pt-1 text-xs text-white/85" aria-live="polite">
							{#if failed === i}Could not add it to your bag. Try again.{:else if inBag.has(i)}<a class="underline underline-offset-2" href="/cart">View bag</a>{/if}
						</p>
					</div>
				</div>
			</li>
		{/each}
	</ul>

	<button type="button" class="reels__icon absolute right-3 top-[max(0.75rem,env(safe-area-inset-top))] z-20" aria-label="Close" onclick={close}>
		<X class="size-5" aria-hidden="true" />
	</button>
</div>

{#if sheetProduct}
	<Drawer.Root open={sheetOpen} onOpenChange={(o) => !o && closeSheet()}>
		<Drawer.Content class="reels__sheet mx-auto max-w-lg" data-testid="reel-size-sheet">
			<div class="px-4 pb-[calc(1.5rem_+_env(safe-area-inset-bottom))] pt-3">
				<Drawer.Header class="p-0 pb-3 text-left">
					<Drawer.Title class="text-base font-semibold">Select {String(sizeOptionOf(sheetProduct)?.title || 'size').toLowerCase()}</Drawer.Title>
					<Drawer.Description class="sr-only">Choose a size to add {sheetProduct.title} to your bag.</Drawer.Description>
				</Drawer.Header>
				<div class="flex flex-wrap gap-2" role="group" aria-label="Sizes">
					{#each sheetSizes as choice (choice.value)}
						<Button
							variant="plain"
							data-testid="reel-size-option"
							disabled={choice.soldOut}
							class="h-11 min-w-[3.5rem] border border-border-strong bg-background px-4 text-sm font-medium text-foreground hover:border-foreground"
							onclick={() => add(sheetFor, choice.variant)}
						>
							{choice.value}
							{#if choice.soldOut}<span class="sr-only">— sold out</span>{/if}
						</Button>
					{/each}
				</div>
			</div>
		</Drawer.Content>
	</Drawer.Root>
{/if}

<style>
	/* Over everything, a store's chat bubble included (they sit near the top of the range), and
	   the size sheet over the viewer. */
	.reels {
		z-index: 2147483600;
	}
	:global(.reels__sheet) {
		z-index: 2147483601 !important;
	}
	.reels__list {
		scrollbar-width: none;
	}
	.reels__list::-webkit-scrollbar {
		display: none;
	}
	.reels__icon {
		display: grid;
		width: 2.75rem;
		height: 2.75rem;
		place-items: center;
		border-radius: 9999px;
		background: rgb(0 0 0 / 0.5);
		color: #fff;
		transition: transform 200ms ease;
	}
	.reels__icon:hover {
		transform: scale(1.05);
	}
	.reels__icon:active {
		transform: scale(0.95);
	}
	.reels__icon:focus-visible {
		outline: 2px solid #fff;
		outline-offset: 2px;
	}
	/* The caption reads over any video: dark at the foot, clear above. */
	.reels__card {
		padding-bottom: max(1rem, env(safe-area-inset-bottom));
		background: linear-gradient(to top, rgb(0 0 0 / 0.92) 0%, rgb(0 0 0 / 0.8) 40%, rgb(0 0 0 / 0.45) 70%, transparent);
		text-shadow: 0 1px 2px rgb(0 0 0 / 0.6);
	}
	:global(.reels__add) {
		transition: transform 150ms ease, background-color 150ms ease;
	}
	:global(.reels__add:active) {
		transform: scale(0.98);
	}
	@media (prefers-reduced-motion: reduce) {
		.reels__icon,
		:global(.reels__add) {
			transition: none;
		}
		.reels__icon:hover,
		.reels__icon:active,
		:global(.reels__add:active) {
			transform: none;
		}
	}
</style>
