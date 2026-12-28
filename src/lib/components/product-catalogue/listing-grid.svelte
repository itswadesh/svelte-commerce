<script lang="ts">
	import { navigating, page } from '$app/state'
	import { appendUnique } from '$lib/utils/append-unique'
	import { afterNavigate, beforeNavigate } from '$app/navigation'
	import Pagination from '$lib/components/common/pagination.svelte'
	import ProductCard from '$lib/components/product-catalogue/product-card.svelte'
	import Skeleton from '$lib/components/ui/skeleton/skeleton.svelte'
	import { SearchService } from '$lib/core/services/index.js'
	import { toCssRatio } from '$lib/theme/aspect-ratio.js'
	import { facetKeys, readAppliedFilters, urlWithoutAnyFilter } from './scope-filters.js'
	import { themeOptions } from '$lib/composer/theme-options.js'
	import { trackViewItemList } from '$lib/analytics'

	const data = $derived(page.data)
	const options = $derived(themeOptions(data?.themeSettings))
	const categoryName = $derived(data?.products?.categoryHierarchy?.at(-1)?.name ?? '')

	// The ratio the product cards below actually resolve to, so the load-more skeletons reserve the
	// height the incoming products will occupy. Hard-coding `aspect-square` here worked only while
	// the card itself was hard-coded square; now that the card honours the store's
	// productImageAspectRatio, a square placeholder would jump on every page of an infinite scroll.
	const cardRatio = $derived(toCssRatio(page?.data?.store?.productImageAspectRatio, '1:1'))
	const searchService = new SearchService(fetch)
	const listingQueryKey = $derived.by(() => {
		const params = new URLSearchParams(page.url.search)
		params.delete('page')
		return `${page.url.pathname}?${params.toString()}`
	})

	// Seeded from the SSR payload, NOT from the $effect below: effects never run on the server, so
	// starting this at [] meant the server rendered an empty grid — no product cards and no product
	// links — on /products and every /[slug] category, for every crawler that does not execute JS.
	let products = $state<any[]>(data.products?.data ?? [])
	let currentPage = $state(Number(page.url.searchParams.get('page') ?? 1))
	let loadingMore = $state(false)
	let loadFailed = $state(false)
	let previousListingQueryKey = ''
	// The page the URL named when the list was last seeded. The listing key leaves `page` out so the
	// phone's infinite scroll (which never changes the URL) keeps its accumulated list, but the
	// desktop pagination does change it: Next went to ?page=2, the new products arrived in
	// page.data, and the grid kept drawing page 1 because the key had not moved.
	let previousUrlPage = 0

	const hasMore = $derived(currentPage < (data.products?.totalPages ?? 0))

	// A refinement is a navigation to this same route with a different query. Ticking a facet or
	// changing the sort used to leave the previous cards and the previous count on screen with
	// nothing acknowledging the tap, until the layout's 700ms overlay blurred the entire page and
	// still did not say which region was updating. Marking just the grid busy is both the honest
	// answer and the quiet one.
	const refining = $derived(!!navigating.to && navigating.to.url.pathname === page.url.pathname)

	const searchTerm = $derived(page.url.searchParams.get('search') ?? '')
	const hasRemovableFilters = $derived(readAppliedFilters(page.url, facetKeys(data?.products?.facets)).some((f) => f.key !== 'search'))

	// Mobile is the viewport Googlebot renders, and the desktop pagination is display:none there.
	// Giving the infinite-scroll trigger a real href keeps page 2+ reachable without JS.
	const nextPageHref = $derived.by(() => {
		const url = new URL(page.url)
		url.searchParams.set('page', String(currentPage + 1))
		return url.pathname + url.search
	})

	// Infinitely-scrolled pages live in component state, so opening a PDP and pressing back used to
	// remount this with only the first 20 items while SvelteKit restored the old scroll position.
	// Park the accumulated list against the listing key so a remount can pick it back up.
	const SCROLL_CACHE_KEY = 'listing-infinite-scroll'

	function readScrollCache(key: string) {
		try {
			const cached = JSON.parse(sessionStorage.getItem(SCROLL_CACHE_KEY) || 'null')
			return cached?.key === key && Array.isArray(cached.products) ? cached : null
		} catch {
			return null
		}
	}

	function writeScrollCache(key: string) {
		try {
			sessionStorage.setItem(SCROLL_CACHE_KEY, JSON.stringify({ key, currentPage, products, scrollY: window.scrollY }))
		} catch {
			// Quota exceeded or storage blocked — accumulation just won't survive a back-navigation.
		}
	}

	// The shopper's place in the list, not just the list. The root layout resets scroll on every
	// pathname change — Back included — which overrides SvelteKit's own restoration, so a listing
	// scrolled to 400px came back at the top after opening a product and pressing Back, and the
	// cache above restored the products under a shopper who was no longer looking at them.
	beforeNavigate(() => {
		if (previousListingQueryKey) writeScrollCache(previousListingQueryKey)
	})

	afterNavigate(({ type }) => {
		if (type !== 'popstate') return

		const cached = readScrollCache(listingQueryKey)
		const top = cached?.scrollY
		if (typeof top !== 'number' || top <= 0) return

		// After the restored cards are in the DOM, otherwise the page is not yet tall enough to
		// scroll to the offset. `instant` because app.css sets `scroll-behavior: smooth`.
		requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo({ top, behavior: 'instant' as ScrollBehavior })))
	})

	$effect(() => {
		const urlPage = Number(page.url.searchParams.get('page') ?? 1)
		const sameListing = listingQueryKey === previousListingQueryKey
		if (sameListing && urlPage === previousUrlPage) return

		const isMount = previousListingQueryKey === ''
		previousListingQueryKey = listingQueryKey
		previousUrlPage = urlPage
		loadFailed = false

		const cached = isMount ? readScrollCache(listingQueryKey) : null

		if (cached && cached.currentPage > urlPage) {
			products = cached.products
			currentPage = cached.currentPage
		} else {
			products = data.products?.data ?? []
			currentPage = urlPage
		}
		// Once per listing (a new category, search, filter or sort) or numbered page, for the products the server sent.
		const hierarchy = data.products?.categoryHierarchy ?? []
		const listName = page.url.searchParams.get('search')
			? 'Search results'
			: (hierarchy[hierarchy.length - 1]?.name ?? 'All products')
		trackViewItemList(data.products?.data, listName, data.store?.currency?.code)
	})

	async function loadNextPage() {
		if (loadingMore || !hasMore) return

		loadingMore = true
		loadFailed = false
		try {
			const nextUrl = new URL(page.url)
			nextUrl.searchParams.set('page', String(currentPage + 1))
			const result = await searchService.searchWithUrl(nextUrl, page.params.slug)
			products = appendUnique(products, result.data)
			currentPage += 1
			writeScrollCache(listingQueryKey)
		} catch (e) {
			// The observer only fires on an intersection *transition*, so a swallowed failure left
			// the sentinel already intersecting and the list silently stopped loading forever.
			console.error('Failed to load more products:', e)
			loadFailed = true
		} finally {
			loadingMore = false
		}
	}

	function infiniteScroll(node: HTMLElement) {
		if (!window.matchMedia('(max-width: 1023px)').matches) return

		const observer = new IntersectionObserver(
			([entry]) => {
				if (entry.isIntersecting) loadNextPage()
			},
			{ rootMargin: '320px 0px' }
		)

		observer.observe(node)
		return { destroy: () => observer.disconnect() }
	}
</script>

{#if !data.products?.data?.length}
	<!-- Say what was looked for and offer the one action that helps. The old copy was a bare
	     "No products found" over a link to /products, which also threw away the search term. -->
	<div class="ed-empty flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
		<!-- Three different situations, said as they are: the words found nothing, the filters left
		     nothing, or there is nothing here to filter yet. -->
		<p class="ed-empty__title text-lg font-medium text-foreground">
			{#if searchTerm}
				No products match “{searchTerm}”
			{:else if hasRemovableFilters}
				No products match these filters
			{:else if categoryName}
				No products in {categoryName} yet
			{:else}
				No products in this shop yet
			{/if}
		</p>
		{#if searchTerm || hasRemovableFilters}
			<p class="max-w-sm text-sm text-muted-foreground">
				{#if hasRemovableFilters}
					Try removing a filter, or search for something more general.
				{:else}
					Try a shorter or more general search term.
				{/if}
			</p>
		{/if}
		{#if hasRemovableFilters}
			<a
				href={urlWithoutAnyFilter(page.url)}
				class="ed-empty__link mt-2 inline-flex h-11 items-center rounded-md border border-input px-4 text-sm font-semibold transition-colors hover:bg-muted"
			>
				Clear all filters
			</a>
		{:else if searchTerm || categoryName}
			<a
				href="/products"
				class="ed-empty__link mt-2 inline-flex h-11 items-center rounded-md border border-input px-4 text-sm font-semibold transition-colors hover:bg-muted"
			>
				Browse all products
			</a>
		{/if}
	</div>

	<!-- Somewhere to go next (Bewakoof study, 2026-11-25): the store's categories, the searches its
	     backend reports as popular, and products in the store's own order, all read with the page
	     (products/+page.ts). A block with nothing behind it is not drawn. -->
	{#if searchTerm && data.noResults}
		{@const next = data.noResults}
		<div class="flex flex-col gap-6 pb-4" data-testid="no-results-next">
			{#each [['Shop by category', next.categories], ['Popular searches', next.searches]] as [heading, links] (heading)}
				{#if links.length}
					<section>
						<h2 class="mb-2 text-base font-semibold text-foreground">{heading}</h2>
						<ul class="flex flex-wrap gap-2">
							{#each links as link (link.href)}
								<li>
									<a
										href={link.href}
										class="nr-chip inline-flex h-11 items-center rounded-md border border-border-strong bg-background px-3 text-sm font-medium text-foreground md:h-9"
										>{link.name}</a
									>
								</li>
							{/each}
						</ul>
					</section>
				{/if}
			{/each}
			{#if next.products.length}
				<section>
					<h2 class="mb-2 text-base font-semibold text-foreground">Recommended</h2>
					<div class="ed-grid intra-gap grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4" data-cols-mobile={options.list_columns_mobile} data-cols-desktop={options.list_columns_desktop}>
						{#each next.products as product (product.id)}
							<ProductCard {product} />
						{/each}
					</div>
				</section>
			{/if}
		</div>
	{/if}
{:else}
	<div
		data-testid="product-grid"
		class="ed-grid intra-gap grid auto-rows-auto grid-cols-2 transition-opacity md:grid-cols-3 xl:grid-cols-4 {refining ? 'opacity-60' : ''}"
		data-cols-mobile={options.list_columns_mobile}
		data-cols-desktop={options.list_columns_desktop}
		aria-busy={refining}
	>
		<!-- High priority for the first row on a phone only. Six high-priority images shared the
		     bandwidth with the one that is the phone's largest paint, which then arrived later. -->
		{#each products as product, i (product.id)}
			<ProductCard {product} priority={i < 2} />
		{/each}
	</div>

	{#if hasMore || loadingMore}
		<div use:infiniteScroll class="mt-2 flex min-h-11 items-center justify-center lg:hidden" aria-live="polite">
			{#if loadingMore}
				<!-- Card-shaped, at the same aspect ratio as the real cards, so the page grows by the
				     height the products will occupy instead of jumping when they arrive. This used to
				     be two 8px grey dashes, which read as a rendering fault rather than as loading. Kept invisible:
				     the owner asked for no placeholder boxes (2026-11-25), only the reserved space. -->
				<span class="sr-only">Loading more products</span>
				<div class="intra-gap invisible grid w-full grid-cols-2" aria-hidden="true">
					{#each Array(2) as _}
						<div class="flex flex-col gap-2">
							<Skeleton class="w-full rounded-md" style="aspect-ratio: var(--product-image-ratio, {cardRatio});" />
							<Skeleton class="h-3 w-3/4" />
							<Skeleton class="h-3 w-1/3" />
						</div>
					{/each}
				</div>
			{:else}
				<a
					href={nextPageHref}
					rel="next"
					onclick={(e) => {
						e.preventDefault()
						loadNextPage()
					}}
					class="inline-flex min-h-11 items-center text-xs font-semibold md:min-h-8 {loadFailed
						? 'ed-empty__link text-primary underline underline-offset-4'
						: 'ed-more text-muted-foreground'}"
				>
					{loadFailed ? 'Retry' : 'Load more'}
				</a>
			{/if}
		</div>
	{:else if products.length > 0}
		<p class="ed-end mt-4 text-center text-xs font-semibold text-muted-foreground lg:hidden">You've reached the end</p>
	{/if}

	<div class="ed-pagination hidden lg:block">
		<Pagination noOfPage={data.products.totalPages} />
	</div>
{/if}

<style>
	/* ---- Refined Editorial · listing grid (default theme only) ---- */

	/* One product-grid rhythm for the whole storefront: --grid-gap-x / --grid-gap-y in app.css,
	   which the home page's product shelves and the product page's related grid read too.
	   Was clamp(16px, 2vw, 28px) / clamp(30px, 3.4vw, 52px) — a 49px trough between card rows at
	   1440px, wider than the card's own title-plus-price block. */
	:global([data-theme='default']) .ed-grid {
		column-gap: var(--grid-gap-x);
		row-gap: var(--grid-gap-y);
	}

	/* A denser column ladder than the Tailwind classes above, and expressed here rather than on
	   the element so the other four themes keep 2 / 3 / 4 with the quarter-width rail they were
	   built against. The default theme's rail is capped at 232px (see listing-page.svelte), which
	   is what makes room for the extra column: it holds the card between 155px and 184px at every
	   width from 360 up, instead of swinging from 160px on a tablet to 205px on a desktop. */
	/* The store's column counts (list_columns_mobile, list_columns_desktop) narrow that ladder. */
	@media (max-width: 767px) {
		:global([data-theme='default']) .ed-grid[data-cols-mobile='one'] {
			grid-template-columns: minmax(0, 1fr);
		}
	}

	@media (min-width: 1024px) {
		:global([data-theme='default']) .ed-grid {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}

		:global([data-theme='default']) .ed-grid[data-cols-desktop='three'] {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}

	@media (min-width: 1280px) {
		:global([data-theme='default']) .ed-grid {
			grid-template-columns: repeat(5, minmax(0, 1fr));
		}

		:global([data-theme='default']) .ed-grid[data-cols-desktop='four'] {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}

		:global([data-theme='default']) .ed-grid[data-cols-desktop='three'] {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}

	/* Empty state. 58vh reserved most of a viewport for one sentence and a button. */
	:global([data-theme='default']) .ed-empty {
		min-height: 30vh;
		gap: 8px;
	}

	:global([data-theme='default']) .ed-empty__title {
		font-family: var(--ed-display);
		font-weight: var(--weight-heading);
		font-size: var(--type-page-title);
		line-height: var(--leading-title);
		letter-spacing: var(--tracking-title);
		text-transform: none;
		color: var(--ed-ink);
	}

	:global([data-theme='default']) .ed-empty__link {
		color: hsl(var(--primary-ink));
		text-underline-offset: 4px;
	}

	:global([data-theme='default']) .ed-more,
	:global([data-theme='default']) .ed-end {
		color: var(--ed-soft);
	}

	.nr-chip {
		transition:
			border-color var(--motion-fast, 150ms) ease,
			background-color var(--motion-fast, 150ms) ease,
			transform var(--motion-fast, 150ms) ease;
	}
	.nr-chip:hover {
		border-color: hsl(var(--foreground));
		background: hsl(var(--muted));
	}
	.nr-chip:active {
		transform: scale(0.97);
	}
	@media (prefers-reduced-motion: reduce) {
		.nr-chip:active {
			transform: none;
		}
	}

	/* Editorial pagination — hairline chips, primary fill for the active page */
	/* The .ed-plp__main column already contributes its 16px gap above this block. */
	:global([data-theme='default'] .ed-pagination) {
		font-family: var(--ed-body);
		margin-top: clamp(4px, 0.8vw, 10px);
	}

	:global([data-theme='default'] .ed-pagination a),
	:global([data-theme='default'] .ed-pagination button) {
		border: 1px solid var(--ed-line);
		border-radius: var(--ed-radius);
		background: var(--ed-surface);
		color: var(--ed-ink);
		font-family: var(--ed-body);
		font-size: var(--type-ui);
		font-weight: 500;
		box-shadow: none;
		transition:
			border-color var(--motion-fast) var(--motion-ease),
			background var(--motion-fast) var(--motion-ease),
			color var(--motion-fast) var(--motion-ease);
	}

	:global([data-theme='default'] .ed-pagination a:hover),
	:global([data-theme='default'] .ed-pagination button:not(:disabled):hover) {
		border-color: hsl(var(--primary-ink));
		background: var(--ed-surface);
		color: hsl(var(--primary-ink));
	}

	:global([data-theme='default'] .ed-pagination a[aria-current='page']) {
		background: hsl(var(--primary));
		border-color: hsl(var(--primary-ink));
		color: hsl(var(--primary-foreground));
	}

	:global([data-theme='default'] .ed-pagination button:disabled) {
		opacity: 0.45;
	}
</style>
