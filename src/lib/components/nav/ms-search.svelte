<script lang="ts">
	import { productHref } from '$lib/product/href'
	import { Clock, ImageOff, Search, Tag } from '@lucide/svelte'
	import * as Command from '$lib/components/ui/command/index.js'
	import * as Dialog from '$lib/components/ui/dialog/index.js'
	// Local renderer: Enter goes to the listing route, `loading` tracks every query, and recent
	// searches and category matches come back without costing a request.
	import MsSearchRenderer from './ms-search-renderer.svelte'
	import Button from '../ui/button/button.svelte'
	import Skeleton from '../ui/skeleton/skeleton.svelte'
	import { priceRoundUp } from '@misiki/kitcommerce-core/utils'
	import { page } from '$app/state'

	let { class: className = '', placeholder = 'Search...', handleCloseSearch = () => {} } = $props()

	let search = $state('')
	// The dialog is built on the first open and kept from then on, so later closes still animate.
	// Built up front it hydrated a closed bits-ui Dialog on every page, ~15 ms of a phone's
	// start-up for a panel most visits never open.
	let opened = $state(false)

	// A link in the panel closes it on the next task, never inside its own click. Closing clears
	// the query, so the list swaps to the recommended products straight away, and the unkeyed
	// rows are reused: the anchor that was clicked becomes the first recommendation. The browser
	// flushes Svelte's update between click listeners, so by the time SvelteKit's router (on the
	// document, last in line) read the anchor, its href was another product's. Clicking
	// "Boroline Antiseptic Cream" opened Neeraj Mango Pickle (20 Dec 2026). Waiting one task lets
	// every listener see the link the shopper clicked.
	function closeAfterClick(closeSearch: () => void) {
		setTimeout(() => {
			closeSearch()
			handleCloseSearch()
		})
	}
</script>

<MsSearchRenderer bind:search>
	{#snippet content({
		searchResults,
		showSearchResults,
		loading,
		searchPlugin,
		expandSearch,
		showSearch,
		closeSearch,
		submitSearch,
		recentSearches,
		clearRecentSearches,
		runSearch,
		categoryMatches
	})}
		<!-- `plugins.search.active === false` means the store has no search backend (e.g. the
		     non-Litekart connectors serve empty autocomplete) — hide the trigger entirely.
		     `undefined` keeps the icon for stores that predate the plugin toggle. -->
		{#if searchPlugin?.active !== false}
			<Button
				variant="ghost"
				size="icon"
				class="rounded-full text-foreground transition-colors hover:text-primary [&_svg]:size-5"
				aria-label="Open search"
				aria-haspopup="dialog"
				aria-expanded={expandSearch && showSearchResults}
				onclick={() => {
					opened = true
					showSearch()
				}}
			>
				<Search class="h-5 w-5" />
				<!-- Shown only by the default theme's own look (theme/default/street.css), which draws the
				     button as a search field from md up; hidden everywhere else. -->
				<span class="head-search__hint hidden" aria-hidden="true">Search products</span>
			</Button>
		{/if}

		<!-- The dialog primitive, not a hand-rolled fixed overlay. The old panel carried the dialog
		     ARIA but none of the behaviour: Tab walked out of it into the cart and hero links
		     underneath, Escape only worked while focus sat in the input, the page behind it still
		     scrolled, and closing never returned focus to the trigger. -->
		<!-- `manageHistory={false}`: the shared Dialog wrapper otherwise pushes a duplicate history
		     entry on open and pops it with `history.back()` on close. Every close in this panel
		     coincides with a navigation — a product link, a category link, the see-all row — so that
		     pop landed on top of the navigation and put the shopper straight back where they were.
		     Escape, the close control and the backdrop all still dismiss the panel. -->
		{#if opened}
			<Dialog.Root
				manageHistory={false}
				open={expandSearch && showSearchResults}
				onOpenChange={(open: boolean) => {
					if (open) return
					closeSearch()
					handleCloseSearch()
				}}
			>
				<!-- One surface. This used to carry a scoped stylesheet block painting the panel from
			     `--ed-surface`, `--ed-line`, `--ed-radius` and a hard-coded rgba shadow — but those
			     three are literal aliases of `--card`, `--border` and `--radius`, so the block was a
			     second vocabulary for tokens that already exist, and the shadow was the only value in
			     it that was not. The portal lands outside the shell's [data-theme] wrapper but inside
			     <html>'s copy of it, so plain utilities resolve correctly here. -->
				<Dialog.Content
					class="search-dialog top-4 block w-[calc(100%-2rem)] max-w-xl translate-y-0 gap-0 overflow-hidden rounded-radius border bg-popover p-0 shadow-z-10 sm:top-[12vh] {className}"
				>
					<Dialog.Title class="sr-only">Search products</Dialog.Title>
					<Dialog.Description class="sr-only"
						>Type to see matching categories and products, or press Enter for the full result list.</Dialog.Description
					>

					<!-- `shouldFilter={false}`: the store has already matched the term server-side, so a
				     second client-side pass would only drop hits it does not recognise. -->
					<Command.Root shouldFilter={false} loop class="max-h-[80vh] bg-transparent">
						<!-- The query is the panel's header, not a field sitting inside it. The input drew its
					     own border and then the global :focus-visible ring added `ring-2 ring-offset-2` on
					     top, so the top of the panel was a box inside a box inside a box, with the close
					     control stranded in the gutter beside it. The rule under the header is the focus
					     indicator instead: it thickens and takes the ring colour on focus-within, which is
					     visible across the full width and belongs to the surface rather than fighting it. -->
						<div class="search-dialog__field border-b border-border pr-14 transition-colors focus-within:border-ring">
							<Command.Input
								data-testid="search-input"
								class="h-14 text-base focus-visible:ring-0 focus-visible:ring-offset-0"
								bind:value={search}
								placeholder={searchPlugin?.placeholder || placeholder || 'Search products...'}
								aria-label={searchPlugin?.placeholder || 'Search products'}
								autocomplete="off"
								enterkeyhint="search"
							/>
						</div>

						<Command.List class="max-h-[min(65vh,26rem)] p-1.5 scrollbar-thin scrollbar-track-transparent">
							<!-- First in the DOM on purpose, and that is a behaviour rather than a layout choice:
						     the list's first row is the one Enter activates, so the exit to the full result
						     set is always what Enter does — while suggestions are still loading, and on a
						     term the store carries nothing for. What changed is its weight. cmdk selects the
						     first row automatically, and with `aria-selected:bg-muted` that made a filled
						     grey bar the heaviest thing in the panel: the fallback outranked the answer. The
						     selected state is now a tint and a left accent, so you can still see what Enter
						     will do without it shouting over the product you were looking for. -->
							{#if search.trim()}
								<Command.Group class="p-0">
									<Command.Item
										value="see-all-results"
										class="h-11 justify-between gap-3 rounded-radius border-l-2 border-transparent px-2.5 text-sm aria-selected:border-l-primary aria-selected:bg-muted/60 aria-selected:text-foreground"
										onSelect={() => {
											submitSearch()
											handleCloseSearch()
										}}
									>
										<span class="min-w-0 truncate">See all results for “{search.trim()}”</span>
										<!-- Which key does this, shown where there is a keyboard to press it. -->
										<kbd
											class="hidden shrink-0 rounded border bg-muted px-1.5 py-0.5 font-sans text-[11px] font-medium text-muted-foreground sm:inline-block"
											>Enter</kbd
										>
									</Command.Item>
								</Command.Group>
							{/if}

							{#if loading}
								<!-- Same row height as a real suggestion, so the panel does not pump between the
							     loading and loaded states on every keystroke. -->
								<div class="space-y-1 p-1" aria-label="Loading suggestions">
									{#each Array(4) as _}
										<Skeleton class="h-12 w-full rounded-radius" />
									{/each}
								</div>
							{:else}
								{#if !search.trim() && recentSearches.length}
									<!-- Styled as a group heading rather than as its own thing. This row used to be
								     `text-xs font-semibold uppercase` while the Categories and
								     Products headings below it came from `Command.Group heading` — two heading
								     treatments in one short list, one of them shouting. -->
									<div class="flex items-center justify-between gap-2 px-2.5 pb-1 pt-2">
										<p class="text-xs font-medium text-muted-foreground">Recent searches</p>
										<button
											type="button"
											class="rounded-radius px-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
											onclick={clearRecentSearches}
										>
											Clear
										</button>
									</div>
									<Command.Group class="p-0">
										{#each recentSearches as term}
											<Command.Item
												value={`recent-${term}`}
												class="h-12 gap-3 rounded-radius border-l-2 border-transparent px-2.5 text-sm aria-selected:border-l-primary aria-selected:bg-muted/60 aria-selected:text-foreground"
												onSelect={() => {
													runSearch(term)
													handleCloseSearch()
												}}
											>
												<Clock class="size-4 shrink-0 text-muted-foreground" />
												<span class="truncate">{term}</span>
											</Command.Item>
										{/each}
									</Command.Group>
								{/if}

								{#if categoryMatches.length}
									<Command.Group heading="Categories" class="p-0">
										{#each categoryMatches as category}
											<Command.LinkItem
												href={category.href}
												value={`category-${category.href}`}
												class="h-12 gap-3 rounded-radius border-l-2 border-transparent px-2.5 text-sm aria-selected:border-l-primary aria-selected:bg-muted/60 aria-selected:text-foreground"
												onclick={() => closeAfterClick(closeSearch)}
											>
												<Tag class="size-4 shrink-0 text-muted-foreground" />
												<span class="truncate capitalize">{category.name}</span>
											</Command.LinkItem>
										{/each}
									</Command.Group>
								{/if}

								{#if searchResults.length}
									<!-- "Recommended", the listing's own word for the store's order: nothing here
								     counts sales, so "Popular right now" claimed what no one had measured. -->
									<Command.Group heading={search.trim() ? 'Products' : 'Recommended'} class="p-0">
										{#each searchResults as result}
											<!-- Real anchors, so a shopper comparing two suggestions can middle-click or
										     long-press them into background tabs and a screen reader can list them. -->
											<Command.LinkItem
												href={productHref(result?.slug)}
												value={`product-${result?.slug}`}
												class="min-h-14 items-start gap-3 rounded-radius border-l-2 border-transparent px-2.5 py-2 aria-selected:border-l-primary aria-selected:bg-muted/60 aria-selected:text-foreground"
												onclick={() => closeAfterClick(closeSearch)}
											>
												<!-- 40px, down from 56px. The fallback is the same ImageOff mark the product
											     card and the product page use for a product with no photograph — NOT the
											     product's initial, which this catalogue turned into nonsense: names like
											     "1.50 ct Lab Grown Diamond…" made the column read 1 · 2 · 4 · 0 · 2, a
											     numbered list whose numbers meant nothing and did not even ascend. A
											     uniform quiet placeholder says "no photo"; digits say "broken". -->
												<span class="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-radius border bg-card">
													{#if result.thumbnail}
														<img src={result.thumbnail} alt="" class="size-full object-cover" data-vt-product-media={result?.slug} />
													{:else}
														<ImageOff class="size-4 shrink-0 text-muted-foreground/60" aria-hidden="true" />
													{/if}
												</span>
												<!-- Two lines, not one. Truncated to a single line on a 390px phone, seven
											     suggestions all read "1.50 ct Lab Grown Diamond F VS…" — the panel offered
											     a choice between seven identical strings, and what separates these
											     products (Fancy Ring, Mens Band, 14k Rose) lives in the tail it cut. -->
												<span class="line-clamp-2 min-w-0 flex-1 self-center text-left text-sm font-medium leading-snug text-foreground">
													{result.name || result.title}
												</span>
												{#if result.price}
													<!-- Right-aligned, so a scanning eye gets one price column instead of a
												     price that starts wherever the title happened to end. -->
													<span class="shrink-0 self-center text-sm tabular-nums text-muted-foreground">
														{priceRoundUp(result?.price, page?.data?.store?.currency?.code)}
													</span>
												{/if}
											</Command.LinkItem>
										{/each}
									</Command.Group>
								{:else if search.trim()}
									<!-- Both empty states used to open with a 60px tinted circle holding a magnifier.
								     An empty result is a moment for direction, not for a medallion. -->
									<div class="px-3 py-8 text-center">
										<p class="text-sm font-medium text-foreground">No suggestions for “{search.trim()}”</p>
										<p class="mt-1 text-sm text-muted-foreground">Check the spelling, or try a shorter word.</p>
										<Button variant="outline" href="/products" class="mt-4 h-10 text-sm" onclick={() => closeAfterClick(closeSearch)}>
											Browse all products
										</Button>
									</div>
								{:else if !recentSearches.length}
									<p class="px-3 py-8 text-center text-sm text-muted-foreground">Start typing to search products.</p>
								{/if}
							{/if}
						</Command.List>
					</Command.Root>
				</Dialog.Content>
			</Dialog.Root>
		{/if}
	{/snippet}
</MsSearchRenderer>
