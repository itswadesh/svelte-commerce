<script lang="ts">
	/**
	 * The home page's category row on phones (GoCommerce D414), on when the store switches on
	 * "Category row": its top-level categories as small pictures with their names, in one row the
	 * shopper swipes. Suyaki asked for it, 3 Dec 2026.
	 *
	 * Drawn on the server from the same list the themes' category sections use, every tile a fixed
	 * size, so nothing moves when it loads. Native scroll snap, no carousel library. A category with
	 * no picture gets its first letter on a plain tile, never a stand-in photo.
	 */
	type Tile = { slug?: string; name?: string; link?: string; thumbnail?: string }
	let { categories = [] }: { categories?: Tile[] } = $props()

	const tiles = $derived(categories.filter((c) => c?.name && (c.link || c.slug)))
</script>

{#if tiles.length}
	<nav class="cat-row md:hidden" aria-label="Categories" data-testid="category-row">
		<ul class="flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 py-3">
			{#each tiles as c, i (c.slug ?? c.name)}
				<li class="w-[72px] shrink-0 snap-start">
					<a href={c.link || `/${c.slug}`} class="tile flex flex-col items-center gap-1.5 text-center">
						{#if c.thumbnail}
							<img
								src={c.thumbnail}
								alt=""
								width="64"
								height="64"
								loading={i < 5 ? 'eager' : 'lazy'}
								decoding="async"
								class="h-16 w-16 rounded-2xl bg-muted object-cover"
							/>
						{:else}
							<span class="grid h-16 w-16 place-items-center rounded-2xl bg-muted text-xl font-semibold text-muted-foreground" aria-hidden="true">
								{c.name!.trim().charAt(0).toUpperCase()}
							</span>
						{/if}
						<!-- w-full: a centred flex item is sized to its text, and Chrome sizes a line-clamped
						     box at its one-line width, so a long name ran over the next tile (19 Dec 2026). Three
						     lines fit a three-word name such as "Avenger Corporate Edition" in full. -->
						<span class="line-clamp-3 w-full hyphens-auto break-words text-xs font-medium leading-tight text-foreground">{c.name}</span>
					</a>
				</li>
			{/each}
		</ul>
	</nav>
{/if}

<style>
	ul {
		scrollbar-width: none;
		scroll-padding-inline: 1rem;
	}
	ul::-webkit-scrollbar {
		display: none;
	}
	.tile {
		transition:
			transform 150ms ease,
			opacity 150ms ease;
		-webkit-tap-highlight-color: transparent;
	}
	.tile:active {
		transform: scale(0.95);
		opacity: 0.8;
	}
	.tile:focus-visible {
		outline: 2px solid var(--color-primary, currentColor);
		outline-offset: 2px;
		border-radius: 1rem;
	}
	@media (prefers-reduced-motion: reduce) {
		.tile {
			transition: none;
		}
		.tile:active {
			transform: none;
		}
	}
</style>
