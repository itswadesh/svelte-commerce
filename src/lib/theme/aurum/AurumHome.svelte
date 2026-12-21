<script lang="ts">
	import { page } from '$app/state'
	import { ArrowLeft, ArrowRight } from '@lucide/svelte'
	import ProductCard from '$lib/components/product-catalogue/product-card.svelte'
	import { gardenHome, type GardenCategoryInput } from '../garden-bazaar/garden-home.js'
	import type { ComposerSection } from '$lib/composer/helpers.js'

	let { sections, categories = [], fallback = [] }: {
		sections: ComposerSection[]
		categories?: GardenCategoryInput[]
		fallback?: any[]
	} = $props()
	const view = $derived(gardenHome(sections, categories))
	const items = $derived(view.featured?.products ?? fallback)
	const slides = $derived(view.slides.length ? view.slides : [{
		image: view.categories.find(c => c.image)?.image || items[0]?.thumbnail,
		mobileImage: '', heading: page.data.store?.name || 'Fine jewellery', text: '',
		href: '/products', buttonText: 'Discover the collection'
	}])
	const shapes = $derived(view.collections?.items ?? [])
	let position = $state(0)
	let selected = $state(0)
	const current = $derived(position % slides.length)
	const cut = $derived(shapes[selected] || shapes[0])
	let startX = 0
	function move(step: number) {
		position = (current + step + slides.length) % slides.length
	}
</script>

<div class="au-home">
	<section class="au-hero" aria-label="Featured collections" aria-roledescription="carousel"
		ontouchstart={e => startX = e.touches[0].clientX}
		ontouchend={e => {
			const dx = startX - e.changedTouches[0].clientX
			if (Math.abs(dx) > 52) move(Math.sign(dx))
		}}>
		<div class="au-track" style:transform={'translateX(-' + current * 100 + '%)'}>
			{#each slides as slide, i}
				<div class="au-slide" inert={current !== i} aria-hidden={current !== i}>
					<a class="au-photo" href={slide.href || '/products'} tabindex="-1" aria-hidden="true">
						{#if slide.image}
							<picture>
								{#if slide.mobileImage}<source media="(max-width:700px)" srcset={slide.mobileImage} />{/if}
								<img src={slide.image} alt="" fetchpriority={i === 0 ? 'high' : 'auto'} />
							</picture>
						{/if}
					</a>
					<div class="au-copy">
						<div>
							<h1>{slide.heading || page.data.store?.name}</h1>
							{#if slide.text}<p>{slide.text}</p>{/if}
						</div>
						<a class="au-btn" href={slide.href || '/products'}>{slide.buttonText || 'Shop now'} <ArrowRight size={16} /></a>
					</div>
				</div>
			{/each}
		</div>
		{#if slides.length > 1}
			<div class="au-controls">
				<span aria-live="polite">{current + 1} / {slides.length}</span>
				{#each slides as _, i}
					<button aria-label={'Slide ' + (i + 1)} aria-pressed={i === current} onclick={() => position = i}></button>
				{/each}
				<button aria-label="Previous slide" onclick={() => move(-1)}><ArrowLeft size={18} /></button>
				<button aria-label="Next slide" onclick={() => move(1)}><ArrowRight size={18} /></button>
			</div>
		{/if}
	</section>

	{#if view.categoryRail}
		<section class="au-categories">
			<h2>Explore by category</h2>
			<div class="au-tiles">
				{#each view.categoryRail.items as tile}
					<a href={tile.href || '/products'}>
						{#if tile.image}<img src={tile.image} alt="" loading="lazy" />{/if}
						<span>{tile.title}<ArrowRight size={20} /></span>
					</a>
				{/each}
			</div>
		</section>
	{/if}

	{#if cut}
		<section class="au-cuts">
			<h2>{view.collections?.title || 'Shop by Shape'}</h2>
			{#if view.collections?.subtitle}<p>{view.collections.subtitle}</p>{/if}
			<div class="au-tabs">
				{#each shapes as shape, i}
					<button aria-pressed={shape === cut} onclick={() => selected = i}>
						<img src={shape.image} alt="" width="28" height="28" />{shape.title}
					</button>
				{/each}
			</div>
			{#key cut}
				<div class="au-stage">
					<img src={cut.image} alt="" loading="lazy" />
					<div aria-live="polite">
						<small>{String(shapes.indexOf(cut)+1).padStart(2,'0')} / {shapes.length}</small>
						<h3>{cut.title}</h3><p>{cut.text}</p>
						<a class="au-btn" href={cut.href || '/products'}>Shop all {cut.title} <ArrowRight size={16} /></a>
					</div>
				</div>
			{/key}
		</section>
	{/if}

	{#each view.spaces?.items ?? [] as feature, i}
		<section class="au-feature" class:reverse={i % 2 === 1}>
			{#if feature.image}<img src={feature.image} alt="" loading="lazy" />{/if}
			<div>
				<h2>{feature.title}</h2><p>{feature.text}</p>
				{#if feature.href}<a class="au-btn" href={feature.href}>{feature.cta || 'Explore'} <ArrowRight size={16} /></a>{/if}
			</div>
		</section>
	{/each}
	{#each [items, sections.filter(s => s.type === 'product-grid' && s.products?.length).length > 1 ? view.catalogue?.products : []] as row, i}
		{#if row?.length}
			<section class="au-shelf">
				<h2>{i ? view.catalogue?.title || 'New arrivals' : view.featured?.title || 'Featured pieces'}</h2>
				<a href={i && view.catalogue?.link || '/products'}>View all →</a>
				<div class="au-products">{#each row as product}<ProductCard {product} aspectRatio="1 / 1" />{/each}</div>
			</section>
		{/if}
	{/each}
</div>
