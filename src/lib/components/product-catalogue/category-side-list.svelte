<script lang="ts">
	import { productHref } from '$lib/product/href'
	import { page } from '$app/state'
	import { replaceState } from '$app/navigation'
	import { ArrowRight } from '@lucide/svelte'
	import { SearchService } from '$lib/core/services/index.js'
	import { formatPrice } from '$lib/utils/price'
	import { pickCategory } from './category-side-list.js'
	import { themeOptions } from '$lib/composer/theme-options.js'

	type Category = { id?: string; name: string; slug: string; img?: string; count?: number }
	type Product = { id?: string; slug: string; name?: string; title?: string; price: number | null; thumbnail?: string; image_url?: string }
	type Shelf = { items: Product[]; page: number; pages: number; count: number; failed?: boolean }

	let { categories }: { categories: Category[] } = $props()

	const searchService = new SearchService(fetch)
	const currency = $derived(page.data?.store?.currency?.code)
	// The store can hide "N items" by the category's name (GoCommerce D564).
	const showCount = $derived(themeOptions(page.data?.themeSettings).categories_item_count)

	// The category in the link (?c=), so a shared link or a reload opens the same one; else the first.
	// A tap is kept here: replaceState changes the address bar but not page.url.
	let chosen = $state(page.url.searchParams.get('c'))
	const current = $derived(pickCategory(categories, chosen))
	// What each category has loaded so far, kept so going back to one is instant.
	let shelves = $state<Record<string, Shelf>>({})
	let loading = $state(false)
	const shelf = $derived(current ? shelves[current.slug] : undefined)

	async function load(slug: string) {
		const had = shelves[slug]
		if (loading || (had && (had.page >= had.pages || had.failed))) return
		loading = true
		const next = (had?.page ?? 0) + 1
		try {
			const url = new URL(`/${slug}`, page.url.origin)
			if (next > 1) url.searchParams.set('page', String(next))
			const r = await searchService.searchWithUrl(url, slug)
			shelves[slug] = {
				items: [...(had?.items ?? []), ...((r.data ?? []) as Product[])],
				page: next,
				pages: r.totalPages || 1,
				count: r.count ?? 0
			}
		} catch (e) {
			console.error('Could not load products for', slug, e)
			shelves[slug] = { items: had?.items ?? [], page: had?.page ?? 0, pages: had?.pages ?? 1, count: had?.count ?? 0, failed: true }
		} finally {
			loading = false
		}
	}

	// Only on a phone: on a computer the page shows the usual grid and this block is hidden, so it
	// must not fetch anything there.
	$effect(() => {
		const slug = current?.slug
		if (slug && !shelves[slug] && matchMedia('(max-width: 767.98px)').matches) load(slug)
	})

	function choose(c: Category) {
		if (c.slug === current?.slug) return
		const url = new URL(page.url)
		url.searchParams.set('c', c.slug)
		replaceState(url, {})
		chosen = c.slug
		window.scrollTo({ top: 0 })
	}

	function retry() {
		if (!current) return
		const s = shelves[current.slug]
		if (s) shelves[current.slug] = { ...s, failed: false }
		load(current.slug)
	}

	// More products as the shopper nears the end of the list.
	function more(node: HTMLElement) {
		const io = new IntersectionObserver(([e]) => e.isIntersecting && current && load(current.slug), { rootMargin: '400px 0px' })
		io.observe(node)
		return { destroy: () => io.disconnect() }
	}

	const initial = (name: string) => name.trim().charAt(0).toUpperCase()
</script>

<div class="side-list">
	<nav class="side-list__rail" aria-label="Categories">
		<ul class="m-0 list-none p-0">
			{#each categories as c (c.id ?? c.slug)}
				{@const on = c.slug === current?.slug}
				<li>
					<a
						href="?c={c.slug}"
						class="side-list__cat"
						class:is-on={on}
						aria-current={on ? 'true' : undefined}
						onclick={(e) => {
							e.preventDefault()
							choose(c)
						}}
					>
						<span class="side-list__pic">
							{#if c.img}
								<img src={c.img} alt="" loading="lazy" decoding="async" />
							{:else}
								<span aria-hidden="true" style="font-family: var(--font-heading);">{initial(c.name)}</span>
							{/if}
						</span>
						<span class="side-list__name">{c.name}</span>
					</a>
				</li>
			{/each}
		</ul>
	</nav>

	<section class="side-list__shelf" aria-labelledby="side-list-title" aria-busy={loading}>
		{#if current}
			<div class="mb-3 flex items-baseline justify-between gap-2">
				<h2 id="side-list-title" class="min-w-0 break-words text-base font-semibold" style="font-family: var(--font-heading);">
					{current.name}
					{#if shelf?.count && showCount}<span class="ml-1 text-xs font-normal text-muted-foreground">{shelf.count} {shelf.count === 1 ? 'item' : 'items'}</span>{/if}
				</h2>
				<a href="/{current.slug}" class="side-list__all">
					Filter<span class="sr-only"> {current.name}</span>
					<ArrowRight class="size-3.5" aria-hidden="true" />
				</a>
			</div>

			{#key current.slug}
				<ul class="side-list__grid m-0 list-none p-0">
					{#each shelf?.items ?? [] as p (p.id ?? p.slug)}
						<li>
							<a href={productHref(p.slug)} class="side-list__product">
								<span class="side-list__photo">
									{#if p.thumbnail || p.image_url}
										<img src={p.thumbnail || p.image_url} alt="" loading="lazy" decoding="async" data-vt-product-media={p.slug} />
									{/if}
								</span>
								<span class="side-list__pname">{p.name || p.title}</span>
								<span class="text-xs font-semibold text-foreground">{formatPrice(p.price, currency)}</span>
							</a>
						</li>
					{/each}
					{#if !shelf || (loading && !shelf.items.length)}
						{#each { length: 6 } as _, i (i)}
							<li aria-hidden="true"><span class="side-list__photo side-list__ghost"></span></li>
						{/each}
					{/if}
				</ul>
			{/key}

			{#if shelf?.failed}
				<p class="mt-4 text-center text-sm text-muted-foreground">
					Couldn't load these.
					<button type="button" class="side-list__retry" onclick={retry}>Try again</button>
				</p>
			{:else if shelf && !shelf.items.length}
				<p class="mt-6 text-center text-sm text-muted-foreground">No products in {current.name} yet.</p>
			{:else if shelf && shelf.page < shelf.pages}
				<div use:more class="h-8" aria-hidden="true"></div>
			{/if}
		{/if}
	</section>
</div>

<style>
	/* The rail stays put under the sticky header row (3.5rem) and above the bottom bar (4rem) while
	   the products scroll with the page. ponytail: fixed offsets match the default header; a theme
	   with a taller sticky row would tuck the rail's top under it. */
	.side-list {
		display: grid;
		grid-template-columns: 5rem minmax(0, 1fr);
		min-height: calc(100dvh - 7.5rem);
	}
	.side-list__rail {
		position: sticky;
		top: 3.5rem;
		align-self: start;
		max-height: calc(100dvh - 7.5rem);
		overflow-y: auto;
		overscroll-behavior: contain;
		scrollbar-width: none;
		border-right: 1px solid hsl(var(--border));
		background: hsl(var(--muted));
	}
	.side-list__cat {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.25rem;
		padding: 0.625rem 0.25rem;
		text-align: center;
		color: hsl(var(--muted-foreground));
		transition:
			background-color 200ms ease,
			color 200ms ease;
	}
	/* The chosen one: a white tile joined to the products, with a bar on its left edge. */
	.side-list__cat::before {
		content: '';
		position: absolute;
		inset-block: 0.5rem;
		left: 0;
		width: 3px;
		border-radius: 0 3px 3px 0;
		background: hsl(var(--primary));
		transform: scaleY(0);
		transition: transform 200ms ease;
	}
	.side-list__cat.is-on {
		background: hsl(var(--background));
		color: hsl(var(--foreground));
		font-weight: 600;
	}
	.side-list__cat.is-on::before {
		transform: scaleY(1);
	}
	.side-list__cat:focus-visible {
		outline: 2px solid hsl(var(--ring));
		outline-offset: -2px;
	}
	.side-list__pic {
		display: grid;
		place-items: center;
		width: 3rem;
		height: 3rem;
		overflow: hidden;
		border-radius: 9999px;
		background: hsl(var(--background));
		font-size: 1.25rem;
		transition: transform 150ms ease;
	}
	.side-list__cat:active .side-list__pic {
		transform: scale(0.92);
	}
	.side-list__pic img,
	.side-list__photo img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.side-list__name {
		font-size: 0.6875rem;
		line-height: 1.2;
		overflow-wrap: anywhere;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.side-list__shelf {
		padding: 0.75rem 0.625rem 1.5rem;
	}
	.side-list__all {
		display: inline-flex;
		min-height: 2.75rem;
		align-items: center;
		gap: 0.125rem;
		flex-shrink: 0;
		font-size: 0.75rem;
		font-weight: 500;
		transition: color 150ms ease;
	}
	.side-list__all:hover {
		color: hsl(var(--primary-ink));
	}
	.side-list__grid {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 0.875rem 0.5rem;
		animation: side-list-in 250ms ease both;
	}
	.side-list__product {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		border-radius: 0.375rem;
		transition: transform 150ms ease;
	}
	.side-list__product:active {
		transform: scale(0.97);
	}
	.side-list__product:focus-visible {
		outline: 2px solid hsl(var(--ring));
		outline-offset: 2px;
	}
	.side-list__photo {
		display: block;
		aspect-ratio: 3 / 4;
		overflow: hidden;
		border-radius: 0.375rem;
		background: hsl(var(--muted));
	}
	.side-list__ghost {
		animation: side-list-pulse 1.2s ease-in-out infinite;
	}
	.side-list__pname {
		font-size: 0.6875rem;
		line-height: 1.25;
		color: hsl(var(--foreground));
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.side-list__retry {
		min-height: 2.75rem;
		padding-inline: 0.5rem;
		font-weight: 600;
		text-decoration: underline;
	}
	@keyframes side-list-in {
		from {
			opacity: 0;
			transform: translateY(6px);
		}
	}
	@keyframes side-list-pulse {
		50% {
			opacity: 0.5;
		}
	}
	/* Still for visitors who asked for less motion: the colour change on the chosen category and the
	   fade of new products stay, nothing moves or scales. */
	@media (prefers-reduced-motion: reduce) {
		.side-list__cat::before {
			transition: none;
		}
		.side-list__pic,
		.side-list__product {
			transition: none;
			transform: none !important;
		}
		.side-list__grid {
			animation-name: side-list-fade;
		}
		.side-list__ghost {
			animation: none;
		}
	}
	@keyframes side-list-fade {
		from {
			opacity: 0;
		}
	}
</style>
