<script lang="ts">
	import { taxonomy } from '$lib/core/connectors/taxonomy'
	import Canonical from '$lib/components/seo/canonical.svelte'
	import { ArrowRight } from '@lucide/svelte'
	import { themeOptions } from '$lib/composer/theme-options'
	import CategorySideList from '$lib/components/product-catalogue/category-side-list.svelte'

	import ProductCard from '$lib/components/product-catalogue/product-card.svelte'

	type Card = { name: string; slug: string; img?: string; count?: number }
	type Category = Card & { id?: string; children?: Card[] }

	let { data } = $props()

	const categories = $derived((data.categories ?? []) as Category[])
	// Cards across a phone, as the store chose (GoCommerce D398); tablets and computers keep 3 and 5.
	const cols = $derived(themeOptions(data?.themeSettings).categories_columns_mobile)
	// Or, as the store chose, each grid as one row of small pictures the shopper swipes on a phone.
	const row = $derived(themeOptions(data?.themeSettings).categories_layout_mobile === 'row')
	// Or, on a phone, the categories as a side list with the chosen one's products beside it, like a
	// shopping app (GoCommerce D528). Computers keep the grid below.
	const side = $derived(themeOptions(data?.themeSettings).categories_layout_mobile === 'sidebar' && categories.length > 0)
	// Each picture as a small circle with the name under it, like the home page's category row, on
	// phones and computers alike (Picture shape: Circle). Rounded cards otherwise, as before.
	const circle = $derived(themeOptions(data?.themeSettings).categories_picture_shape === 'circle')
	// A top category with sub-categories gets a section of its own: its own picture first, as "All
	// <name>", then its sub-categories as cards. The ones without share one grid at the top. One
	// parent with eight children used to be a single narrow card with eight pills stacked in it.
	const loose = $derived(categories.filter((c) => !c.children?.length))
	const groups = $derived(categories.filter((c) => c.children?.length))

	// The store's popular categories (GoCommerce D555, Pro), in its order, as cards from the list
	// above so they carry the same pictures; a path that is no category here is left out.
	const popularCats = $derived.by(() => {
		const bySlug = new Map(categories.flatMap((c) => [c, ...(c.children ?? [])]).map((c) => [c.slug, c]))
		return themeOptions(data?.themeSettings)
			.categories_popular.map((path) => bySlug.get(path.replace(/^\/+|\/+$/g, '')))
			.filter((c): c is Card => !!c)
	})
	const shelves = $derived(
		[
			{ id: 'featured', title: 'Featured products', href: data.featured?.slug ? `/collections/${data.featured.slug}` : '', products: data.featured?.products ?? [] },
			{ id: 'popular', title: 'Popular products', href: data.popular?.slug ? `/collections/${data.popular.slug}` : '', products: data.popular?.products ?? [] },
			{ id: 'latest', title: 'Latest products', href: '', products: data.latest ?? [] }
		].filter((s) => s.products.length)
	)
	const offers = $derived((data.offers ?? []) as { image: string; mobileImage: string; title: string; link: string }[])

	// Only a count the engine gave; 0 says nothing useful on a card, so it shows none. A store can
	// hide the counts altogether (GoCommerce D564).
	const showCount = $derived(themeOptions(data?.themeSettings).categories_item_count)
	const items = (n?: number) => (n && showCount ? `${n} ${n === 1 ? 'item' : 'items'}` : '')
</script>

<svelte:head>
	<title>{taxonomy.many}</title>
</svelte:head>

{#snippet card(c: Card)}
	<a href="/{c.slug}" class="cat-card group flex flex-col gap-2.5 rounded-lg focus-visible:outline-none">
		<div class="cat-media relative aspect-[4/5] overflow-hidden rounded-lg bg-muted">
			{#if c.img}
				<img
					src={c.img}
					alt=""
					loading="lazy"
					decoding="async"
					class="h-full w-full object-cover transition-transform duration-emphasis ease-standard motion-safe:group-hover:scale-[1.04]"
				/>
			{:else}
				<!-- No picture of its own and no product to borrow one from: the name's first letter in the
				     store's heading font, never an empty grey box. -->
				<span
					class="grid h-full w-full place-items-center text-5xl text-muted-foreground/70 transition-transform duration-emphasis ease-standard motion-safe:group-hover:scale-[1.04]"
					style="font-family: var(--font-heading);"
					aria-hidden="true">{c.name.trim().charAt(0).toUpperCase()}</span
				>
			{/if}
		</div>
		<span class="flex flex-col gap-0.5 px-0.5">
			<span class="line-clamp-2 break-words text-sm font-medium text-foreground transition-colors duration-fast ease-standard group-hover:text-primary-ink"
				>{c.name}</span
			>
			{#if items(c.count)}
				<span class="text-xs text-muted-foreground">{items(c.count)}</span>
			{/if}
		</span>
	</a>
{/snippet}

{#if side}
	<h1 class="sr-only md:hidden">Shop by {taxonomy.one}</h1>
	<div class="md:hidden">
		<CategorySideList {categories} />
	</div>
{/if}

<div class="container max-w-6xl px-4 py-6 md:py-12 {side ? 'max-md:hidden' : ''}">
	<h1 class="mb-8 text-2xl md:mb-10 md:text-3xl" style="font-family: var(--font-heading);">Shop by {taxonomy.one}</h1>

	{#if loose.length}
		<ul class="cat-grid cat-grid--{cols} m-0 list-none p-0" class:cat-grid--row={row} class:cat-grid--circle={circle} class:mb-12={groups.length}>
			{#each loose as c (c.id ?? c.slug)}
				<li>{@render card(c)}</li>
			{/each}
		</ul>
	{/if}

	{#each groups as group (group.id ?? group.slug)}
		<section class="mb-12 last:mb-0" aria-labelledby="cat-{group.slug}">
			<div class="mb-5 flex items-end justify-between gap-4 border-b border-border pb-3">
				<div class="min-w-0">
					<h2 id="cat-{group.slug}" class="break-words text-lg md:text-xl" style="font-family: var(--font-heading);">{group.name}</h2>
					{#if items(group.count)}
						<p class="mt-0.5 text-xs text-muted-foreground">{items(group.count)}</p>
					{/if}
				</div>
				<a
					href="/{group.slug}"
					class="group/all inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-medium text-foreground transition-colors duration-fast ease-standard hover:text-primary-ink"
				>
					View all<span class="sr-only"> {group.name}</span>
					<ArrowRight class="size-4 transition-transform duration-fast ease-standard motion-safe:group-hover/all:translate-x-0.5" aria-hidden="true" />
				</a>
			</div>
			<ul class="cat-grid cat-grid--{cols} m-0 list-none p-0" class:cat-grid--row={row} class:cat-grid--circle={circle}>
				<!-- The parent's own picture opens its section. The 28 Nov redesign drew a parent only
				     as this heading, and stores that had given each main category a picture saw them
				     all vanish. Only when it has one, so a section never starts with a letter tile. -->
				{#if group.img}
					<li>{@render card({ name: `All ${group.name}`, slug: group.slug, img: group.img, count: group.count })}</li>
				{/if}
				{#each group.children ?? [] as c (c.slug)}
					<li>{@render card(c)}</li>
				{/each}
			</ul>
		</section>
	{/each}

	<!-- Each top category's first products under the cards, so a shopper sees what is inside
	     before choosing one (storefront #465). Only when the store turns it on (GoCommerce D538). -->
	{#each data.rows ?? [] as r (r.slug)}
		<section class="mt-10 md:mt-14" aria-labelledby="row-{r.slug}">
			<div class="mb-4 flex items-baseline justify-between gap-4">
				<h2 id="row-{r.slug}" class="text-lg font-medium md:text-xl">
					{r.name}
					{#if r.count && showCount}
						<span class="ml-1 text-sm font-normal text-muted-foreground">{r.count} {r.count === 1 ? 'product' : 'products'}</span>
					{/if}
				</h2>
				<a
					href="/{r.slug}"
					class="group/all inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-medium text-foreground transition-colors duration-fast ease-standard hover:text-primary-ink"
				>
					View all<span class="sr-only"> {r.name}</span>
					<ArrowRight class="size-4 transition-transform duration-fast ease-standard motion-safe:group-hover/all:translate-x-0.5" aria-hidden="true" />
				</a>
			</div>
			<div class="grid grid-cols-2 gap-x-3 gap-y-6 md:grid-cols-4 md:gap-x-4">
				{#each r.products as product (product.id ?? product.slug)}
					<ProductCard {product} />
				{/each}
			</div>
		</section>
	{/each}

	<!-- A Pro store's own picks under the pictures (GoCommerce D555): popular categories, featured,
	     popular and latest products, then its offers banner. The engine sends these settings to no
	     other store, so each is simply absent there. -->
	{#if popularCats.length}
		<section class="mt-10 md:mt-14" aria-labelledby="popular-cats">
			<h2 id="popular-cats" class="mb-4 text-lg font-medium md:text-xl">Popular {taxonomy.many.toLowerCase()}</h2>
			<ul class="pop-row m-0 list-none p-0">
				{#each popularCats as c (c.slug)}
					<li>
						<a href="/{c.slug}" class="pop-card group flex flex-col items-center gap-2 rounded-2xl text-center focus-visible:outline-none">
							<span class="pop-media grid place-items-center overflow-hidden rounded-full bg-muted">
								{#if c.img}
									<img
										src={c.img}
										alt=""
										loading="lazy"
										decoding="async"
										class="h-full w-full object-cover transition-transform duration-emphasis ease-standard motion-safe:group-hover:scale-[1.06]"
									/>
								{:else}
									<span class="text-2xl text-muted-foreground/70" style="font-family: var(--font-heading);" aria-hidden="true"
										>{c.name.trim().charAt(0).toUpperCase()}</span
									>
								{/if}
							</span>
							<span
								class="line-clamp-2 break-words text-xs font-medium text-foreground transition-colors duration-fast ease-standard group-hover:text-primary-ink sm:text-sm"
								>{c.name}</span
							>
						</a>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	{#each shelves as shelf (shelf.id)}
		<section class="mt-10 md:mt-14" aria-labelledby="shelf-{shelf.id}">
			<div class="mb-4 flex items-baseline justify-between gap-4">
				<h2 id="shelf-{shelf.id}" class="text-lg font-medium md:text-xl">{shelf.title}</h2>
				{#if shelf.href}
					<a
						href={shelf.href}
						class="group/all inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-medium text-foreground transition-colors duration-fast ease-standard hover:text-primary-ink"
					>
						View all<span class="sr-only"> {shelf.title.toLowerCase()}</span>
						<ArrowRight class="size-4 transition-transform duration-fast ease-standard motion-safe:group-hover/all:translate-x-0.5" aria-hidden="true" />
					</a>
				{/if}
			</div>
			<div class="grid grid-cols-2 gap-x-3 gap-y-6 md:grid-cols-4 md:gap-x-4">
				{#each shelf.products as product (product.id ?? product.slug)}
					<ProductCard {product} />
				{/each}
			</div>
		</section>
	{/each}

	{#if offers.length}
		<section class="mt-10 flex flex-col gap-4 md:mt-14" aria-label="Offers">
			{#each offers as offer, i (i)}
				{#if offer.link}
					<a href={offer.link} class="offer group block rounded-2xl focus-visible:outline-none">{@render offerPicture(offer)}</a>
				{:else}
					{@render offerPicture(offer)}
				{/if}
			{/each}
		</section>
	{/if}
</div>

{#snippet offerPicture(offer: { image: string; mobileImage: string; title: string })}
	<picture class="block overflow-hidden rounded-2xl bg-muted">
		{#if offer.mobileImage !== offer.image}<source media="(max-width: 767px)" srcset={offer.mobileImage} />{/if}
		<img
			src={offer.image}
			alt={offer.title}
			loading="lazy"
			decoding="async"
			class="h-auto max-h-[30rem] w-full object-cover transition-transform duration-emphasis ease-standard motion-safe:group-hover:scale-[1.02] md:max-h-[26rem]"
		/>
	</picture>
{/snippet}

<Canonical />

<style>
	.cat-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 1.5rem 1rem;
	}
	@media (max-width: 639.98px) {
		.cat-grid--one {
			grid-template-columns: minmax(0, 1fr);
		}
		.cat-grid--three {
			grid-template-columns: repeat(3, minmax(0, 1fr));
			gap: 1rem 0.625rem;
		}
	}
	/* Theme setting categories_layout_mobile: the home page's category row, a 64px picture with its
	   name under it, in one line with native scroll snap. Phones only, like the setting. */
	@media (max-width: 639.98px) {
		.cat-grid--row {
			display: flex;
			gap: 0.75rem;
			overflow-x: auto;
			scroll-snap-type: x mandatory;
			scrollbar-width: none;
			padding-block: 0.25rem;
		}
		.cat-grid--row::-webkit-scrollbar {
			display: none;
		}
		.cat-grid--row > li {
			flex: 0 0 72px;
			scroll-snap-align: start;
		}
		.cat-grid--row .cat-card {
			align-items: center;
			gap: 0.375rem;
			text-align: center;
		}
		.cat-grid--row .cat-media {
			width: 64px;
			height: 64px;
			aspect-ratio: 1;
			border-radius: 1rem;
		}
		.cat-grid--row .cat-media span {
			font-size: 1.25rem;
		}
		.cat-grid--row .cat-card :global(.text-sm) {
			font-size: 0.75rem;
			line-height: 1.25;
		}
		.cat-grid--row .cat-card :global(.text-xs) {
			display: none;
		}
	}
	@media (min-width: 640px) {
		.cat-grid {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	/* Theme setting categories_picture_shape: circle. The picture is cropped to a small circle,
	   centred, with the name under it, like the home page's category row; phones and computers. */
	.cat-grid--circle .cat-card {
		align-items: center;
		text-align: center;
	}
	.cat-grid--circle .cat-media {
		width: 4.5rem;
		height: 4.5rem;
		aspect-ratio: 1;
		border-radius: 9999px;
	}
	.cat-grid--circle .cat-media span {
		font-size: 1.5rem;
	}
	@media (min-width: 640px) {
		.cat-grid--circle .cat-media {
			width: 6rem;
			height: 6rem;
		}
		.cat-grid--circle .cat-media span {
			font-size: 2rem;
		}
	}
	@media (max-width: 639.98px) {
		.cat-grid--row.cat-grid--circle .cat-media {
			width: 64px;
			height: 64px;
		}
	}
	@media (min-width: 1024px) {
		.cat-grid {
			grid-template-columns: repeat(5, minmax(0, 1fr));
			gap: 2rem 1.5rem;
		}
	}
	/* Popular categories (D555): round pictures in a row the shopper swipes on a phone, with native
	   scroll snap; on a computer they wrap. */
	.pop-row {
		display: flex;
		gap: 0.75rem;
		overflow-x: auto;
		scroll-snap-type: x mandatory;
		scrollbar-width: none;
		padding-block: 0.25rem;
	}
	.pop-row::-webkit-scrollbar {
		display: none;
	}
	.pop-row > li {
		flex: 0 0 76px;
		scroll-snap-align: start;
	}
	.pop-media {
		width: 4.25rem;
		height: 4.25rem;
	}
	@media (min-width: 640px) {
		.pop-row {
			flex-wrap: wrap;
			gap: 1.25rem;
			overflow: visible;
		}
		.pop-row > li {
			flex-basis: 104px;
		}
		.pop-media {
			width: 6rem;
			height: 6rem;
		}
	}
	/* Press feedback, and a focus ring around the picture where the eye already is. Without motion
	   the press gives none, and the ring stays. */
	@media (prefers-reduced-motion: no-preference) {
		.cat-card,
		.pop-card,
		.offer {
			transition: transform var(--motion-fast) var(--motion-ease);
		}
		.cat-card:active,
		.pop-card:active {
			transform: scale(0.98);
		}
		.offer:active {
			transform: scale(0.99);
		}
	}
	.cat-card:focus-visible .cat-media,
	.pop-card:focus-visible .pop-media,
	.offer:focus-visible picture {
		outline: 2px solid currentColor;
		outline-offset: 2px;
	}
</style>
