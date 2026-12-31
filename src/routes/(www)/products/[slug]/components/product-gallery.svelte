<script lang="ts" module>
	/**
	 * The main image's rendered width: the full content column on phones and tablets, half of it
	 * from 1024px where the purchase panel sits beside the gallery. Exported so the LCP preload in
	 * product-gallery-section.svelte offers the same candidates and sizes as the image itself.
	 */
	export const GALLERY_IMAGE_SIZES = '(min-width: 1024px) 50vw, 100vw'
</script>

<script lang="ts">
	import { onMount, type Snippet } from 'svelte'
	import LazyImg, { allowEarlyPictures } from '$lib/core/components/image/lazy-img.svelte'
	import * as Carousel from '$lib/components/ui/carousel/index.js'
	import type { CarouselAPI } from '$lib/components/ui/carousel/context.js'
	import { Play, Volume2, VolumeX, X } from '@lucide/svelte'
	import { getSettingState } from '$lib/core/stores/index.js'
	import Button from '$lib/components/ui/button/button.svelte'
	import { cn } from '$lib/core/utils/index.js'
	import { getYoutubeId } from '$lib/core/logic/index.js'
	import YoutubeVideo from '$lib/components/common/youtube-video.svelte'
	import { page } from '$app/state'
	import { themeOptions } from '$lib/composer/theme-options.js'
	import { productBadge } from '$lib/product/badge.js'
	import { dialog } from '$lib/actions/dialog'
	import { slideVideo } from '$lib/actions/slide-video'
	import { fade } from '$lib/motion'
	import { MediaQuery } from 'svelte/reactivity'

	// The gallery paces its own pictures: the first slide is the LCP, the rest come once the page is
	// idle (preloadRest). As early pictures the slides sit off screen sideways yet are fetched with
	// the page, which is what slowed the product page's first paint on 2026-11-25.
	allowEarlyPictures(0)

	// `corner`: controls drawn on the swiped picture itself, so they keep to its corners on a phone,
	// where the picture runs past the page's margins and the dots sit under it.
	/** `focus` is a picture to turn to when it changes: a chosen pack's photo, which leads `images`. */
	// `stage`: drawn in the main picture's own box (the first one, in the grid), for a view that
	// takes the picture's place, such as the product's 3D or 360° view.
	let { images = [], corner, focus = '', stage }: { images?: string[]; corner?: Snippet; focus?: string; stage?: Snippet } = $props()

	// The store's own words for a picture, when it wrote some.
	const pictureAlt = (img: string, index: number) =>
		page.data?.product?.imageAlts?.[img] ||
		`${page.data?.product?.title || page.data?.product?.name || 'Product image'} - View ${index + 1}`

	// The label and the rating on the picture, as on the cards: from the product's own data, and
	// nothing without it. The rating is the reviews this page lists, so the two always agree.
	const options = $derived(themeOptions(page.data?.themeSettings))
	// The grid's pictures are a quarter of the screen each, except where a layout widens them:
	// Runway stacks them one per row, and Heirloom gives a lone picture the whole column.
	const gridLayout = $derived(page.data?.theme?.layout ?? null)
	const gridSizes = $derived(
		gridLayout === 'runway' || (gridLayout === 'heirloom' && images.length === 1) ? '(min-width: 1024px) 55vw, 100vw' : '(min-width: 1024px) 25vw, 50vw'
	)
	const badge = $derived(productBadge(page.data?.product, options.card_badge))
	const ratings = $derived<{ rating?: number }[]>(Array.isArray(page.data?.product?.ratings) ? page.data.product.ratings : [])
	const ratingScore = $derived(
		ratings.length ? Math.floor((ratings.reduce((sum, r) => sum + (Number(r?.rating) || 0), 0) / ratings.length) * 10) / 10 : 0
	)

	// The thumbnail rail shows from sm and the picture grid from lg; below those they are display:none.
	// The server still draws both (it cannot know the width), but a phone drops them as it hydrates
	// rather than building two hidden carousels and fetching their videos' metadata.
	const railShown = new MediaQuery('(min-width: 640px)', true)
	const gridShown = new MediaQuery('(min-width: 1024px)', true)

	let carouselApi: CarouselAPI | null = $state(null)
	let mainCarouselApi: CarouselAPI | null = $state(null)
	let previewCarouselApi: CarouselAPI | null = $state(null)
	let carouselImages = $state<string[]>([])
	let currentIndex = $state(0)
	// The slide whose video the shopper turned the sound on for, or -1, and the view they did it in.
	// Moving to another slide, or opening or closing the full-screen view, mutes it again, so coming
	// back never starts sound by surprise.
	let soundOn = $state(-1)
	let soundView = 'hidden'
	$effect(() => {
		if (soundOn !== -1 && (soundOn !== currentIndex || displayCarousel !== soundView)) soundOn = -1
	})
	let previewVideoPaused = $state<{ [key: string]: boolean }>({})
	let displayCarousel = $state('hidden')
	let selectedImage = $state<string>('')
	const settingState = getSettingState()

	/**
	 * Slides past the first are gated behind an IntersectionObserver, and in a carousel they sit
	 * offscreen horizontally — so their request did not start until the shopper swiped, and every
	 * swipe cost a full round trip against the placeholder. Once the page has gone idle, with the
	 * LCP element and the initial fetches already done, turn the rest on. They fetch at
	 * `fetchpriority="low"`, so swiping becomes instant without taking bandwidth from first paint.
	 * Slide 0 keeps `priority` and is untouched.
	 */
	let preloadRest = $state(false)
	onMount(() => {
		// The timeout is load-bearing. A bare requestIdleCallback can be starved indefinitely when
		// the main thread never goes idle, which is the slow-connection case this preload exists
		// for — so without it the fix would do nothing for the shoppers who need it most.
		// Called on `window` rather than through a detached reference: a bare `rIC(...)` invokes it
		// with an undefined receiver, which some engines reject as an illegal invocation.
		if (typeof window.requestIdleCallback === 'function') {
			const id = window.requestIdleCallback(() => (preloadRest = true), { timeout: 2500 })
			return () => window.cancelIdleCallback?.(id)
		}
		const t = setTimeout(() => (preloadRest = true), 1500)
		return () => clearTimeout(t)
	})

	const [aspectWidth, aspectHeight] = $derived(page?.data?.store?.productImageAspectRatio?.split(':') || ['1', '1'])
	// The shop's picture shape (D128), as on the cards; the store record's ratio when it set none.
	const frameStyle = $derived(`aspect-ratio: var(--product-image-ratio, ${aspectWidth} / ${aspectHeight});`)

	// Picking a pack with its own photo turns the carousel to it; clearing the pick leaves the
	// shopper where they are. `turnedTo` is plain, so only a change of `focus` moves anything.
	let turnedTo = ''
	$effect(() => {
		const want = focus || ''
		if (want === turnedTo) return
		turnedTo = want
		const i = want ? images.indexOf(want) : -1
		if (i >= 0) {
			currentIndex = i
			selectedImage = want
		}
	})

	const onImageClick = (img: string) => {
		selectedImage = img
		currentIndex = images.indexOf(img)
	}

	$effect(() => {
		if (mainCarouselApi && mainCarouselApi.selectedScrollSnap() !== currentIndex) {
			mainCarouselApi.scrollTo(currentIndex)
		}
		if (railShown.current && previewCarouselApi && previewCarouselApi.selectedScrollSnap() !== currentIndex) {
			previewCarouselApi.scrollTo(currentIndex)
		}
	})

	const rearrangeArray = (selectedItem: any, items: any[]) => {
		const index = items.indexOf(selectedItem)
		if (index !== -1) {
			return [...items.slice(index), ...items.slice(0, index)]
		}
		return items
	}

	// A phone's back button closes the gallery rather than leaving the page, as it does the other
	// overlays (modal.svelte): opening adds a history entry, and back takes it off again.
	const modalHistoryKey = '__svelteCommerceModal'
	let ownsHistoryEntry = false

	const showCarousel = (img: string) => {
		carouselImages = images
		displayCarousel = 'flex'
		currentIndex = images.indexOf(img)
		selectedImage = img
		if (!ownsHistoryEntry) {
			history.pushState({ ...history.state, [modalHistoryKey]: true }, '', window.location.href)
			ownsHistoryEntry = true
		}
	}

	const closeGallery = () => {
		displayCarousel = 'hidden'
		// The page's pictures follow the gallery, so the one showing now takes focus back, not the
		// one that opened it (use:dialog leaves focus where this puts it).
		document.querySelector<HTMLElement>('[data-vt-gallery-primary]')?.focus({ preventScroll: true })
	}

	// Closed by the button or Escape: drop the entry, so the next back leaves the page as it should.
	const hideCarousel = () => {
		closeGallery()
		if (ownsHistoryEntry && history.state?.[modalHistoryKey] === true) history.back()
		ownsHistoryEntry = false
	}

	const onPopState = () => {
		if (!ownsHistoryEntry) return
		ownsHistoryEntry = false
		closeGallery()
	}

	const onGalleryKeydown = (e: KeyboardEvent) => {
		if (e.key === 'ArrowLeft') carouselApi?.scrollPrev()
		else if (e.key === 'ArrowRight') carouselApi?.scrollNext()
		else return
		e.preventDefault()
	}

	const videoURLRegex = /mp4$|webm$/
	// A connector that knows which entries are videos says so (GoCommerce D134); a .mov upload or a
	// link with no extension is still a video, never a broken <img>.
	// A colour's own video (a variant's `videos`) counts too: the gallery swaps to that colour's list.
	const knownVideos = $derived(
		new Set<string>([
			...(Array.isArray(page.data?.product?.videos) ? page.data.product.videos : []),
			...(Array.isArray(page.data?.product?.variants) ? page.data.product.variants : []).flatMap((v: { videos?: unknown }) =>
				Array.isArray(v?.videos) ? v.videos : []
			)
		])
	)
	const isVideoURL = (x: string) => knownVideos.has(x) || videoURLRegex.test(x)
	// What a video slide shows before it plays: the first picture in the list on show, which for a
	// picked colour is that colour's own photograph. The frame keeps the picture's shape either way,
	// so nothing moves when the video's first frame arrives.
	const poster = $derived(images.find((x) => !getYoutubeId(x) && !isVideoURL(x)) || undefined)
</script>

<svelte:window onpopstate={onPopState} />

{#if displayCarousel !== 'hidden'}
	<style>
		body {
			overflow: hidden !important;
		}
	</style>
{/if}

<!-- A video's sound, top left of its slide: the share button holds the top right, the label and the
     rating the bottom left, and the video's own controls the bottom edge. It stops the click and the
     key here, or the slide behind it would open the full-screen view. -->
{#snippet soundButton(index: number)}
	<button
		type="button"
		class="absolute left-2 top-2 z-10 grid size-11 place-items-center rounded-full bg-black/55 text-white transition-transform duration-200 hover:scale-105 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white motion-reduce:transition-none motion-reduce:hover:scale-100 motion-reduce:active:scale-100"
		aria-label={soundOn === index ? 'Mute video' : 'Unmute video'}
		aria-pressed={soundOn === index}
		data-testid="video-sound"
		onclick={(e) => {
			e.stopPropagation()
			soundView = displayCarousel
			soundOn = soundOn === index ? -1 : index
		}}
		onkeydown={(e) => e.stopPropagation()}
	>
		{#if soundOn === index}<Volume2 class="size-5" aria-hidden="true" />{:else}<VolumeX class="size-5" aria-hidden="true" />{/if}
	</button>
{/snippet}

{#snippet overlays()}
	<!-- The tag and the rating share the bottom-left corner, as on the cards: at the top, the tag
	     covered the model's face. -->
	{#if badge || ratingScore > 0}
	<div class="edp-gallery__marks">
	{#if badge}
		<span class="edp-gallery__badge" data-testid="product-gallery-badge">{badge}</span>
	{/if}
	{#if ratingScore > 0}
		<!-- Named by its own text, so what a voice user reads on screen ("4.0") is what they can say. -->
		<a href="#reviews" class="edp-gallery__rating">
			<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"
				><path
					fill="currentColor"
					d="M5.58 1.15a.5.5 0 0 1 .84 0l1.528 2.363a.5.5 0 0 0 .291.212l2.72.722a.5.5 0 0 1 .26.799L9.442 7.429a.5.5 0 0 0-.111.343l.153 2.81a.5.5 0 0 1-.68.493L6.18 10.063a.5.5 0 0 0-.36 0l-2.625 1.014a.5.5 0 0 1-.68-.494l.153-2.81a.5.5 0 0 0-.11-.343L.781 5.246a.5.5 0 0 1 .26-.799l2.719-.722a.5.5 0 0 0 .291-.212L5.58 1.149Z"
				/></svg
			>
			<span>{ratingScore.toFixed(1)}</span>
			<span class="sr-only">out of 5, from {ratings.length} {ratings.length === 1 ? 'review' : 'reviews'}</span>
			<span class="edp-gallery__rating-count" aria-hidden="true">| {ratings.length}</span>
		</a>
	{/if}
	</div>
	{/if}
{/snippet}

<!-- The store's pdp_gallery: a carousel everywhere, or on a desktop a two-column grid of every
     picture, the way the reference lays a product out. -->
{#if options.pdp_gallery === 'grid' && gridShown.current}
	<div class="edp-gallery-grid hidden grid-cols-2 gap-2 lg:grid">
		{#each images.filter((img: string) => !getYoutubeId(img) && !isVideoURL(img)) as img, index (img)}
			{#snippet gridPicture()}
				<LazyImg src={img} alt={pictureAlt(img, index)} class="h-full w-full" sizes={gridSizes} priority={index === 0} />
			{/snippet}
			{#if index === 0 && stage}
				<!-- The same cell, holding the stage beside the picture: a stage cannot sit inside a button. -->
				<div class="edp-gallery__frame relative overflow-hidden rounded-radius" style={frameStyle}>
					{@render gridPicture()}
					<button type="button" class="absolute inset-0" onclick={() => showCarousel(img)}>
						<span class="sr-only">View picture {index + 1} full screen</span>
					</button>
					{@render overlays()}
					{@render stage()}
				</div>
			{:else}
				<button type="button" class="edp-gallery__frame relative overflow-hidden rounded-radius" style={frameStyle} onclick={() => showCarousel(img)}>
					<span class="sr-only">View picture {index + 1} full screen</span>
					{@render gridPicture()}
					{#if index === 0}
						{@render overlays()}
					{/if}
				</button>
			{/if}
		{/each}
	</div>
{/if}

<div class="edp-gallery flex flex-col-reverse gap-4 sm:flex-row" class:lg:hidden={options.pdp_gallery === 'grid'}>
	<!-- Preview images -->
	{#if railShown.current}
	<div class="hidden sm:flex sm:w-24 sm:flex-col">
		<Carousel.Root
			opts={{ align: 'start', loop: true }}
			orientation="vertical"
			setApi={(api) => {
				if (api) {
					previewCarouselApi = api
				}
			}}
			class="relative h-[480px] w-full"
		>
			<Carousel.Content class="-mt-2 h-[480px]">
				{#each images as img, idx}
					{@const youtubeId = getYoutubeId(img)}
					<Carousel.Item class="basis-1/5 pt-2">
						<div
							class={cn(
								'relative aspect-square w-full overflow-hidden rounded-radius border p-0.5',
								idx === currentIndex ? 'border-primary' : 'border-muted'
							)}
							role="button"
							tabindex="0"
							onclick={() => onImageClick?.(img)}
							onkeydown={(e) => e.key === 'Enter' && onImageClick?.(img)}
							aria-label="View full image"
						>
							{#if youtubeId}
								<!-- A video's thumbnail: a play mark, not YouTube's poster, so nothing loads from YouTube
								     until the shopper plays it (youtube-video.svelte). -->
								<span class="flex aspect-square h-full w-full items-center justify-center bg-muted text-foreground" aria-hidden="true">
									<Play class="size-5" />
								</span>
							{:else if isVideoURL(img)}
								<video class="aspect-square h-full w-full object-cover" muted playsinline preload="metadata" use:slideVideo={false}>
									<source src={img} />
									Video not supported
								</video>
							{:else}
								<!-- Keyed so the thumbnail fully re-renders when a variant change swaps the image URL. -->
								{#key img}
									<!-- The rail is `sm:w-24` and hidden below sm, so 96px is the real rendered
									     width. Without `sizes` LazyImg emits no srcset and every thumbnail pulls
									     the 1280px render. -->
									<LazyImg
										src={img}
										alt={`${page.data?.product?.title || page.data?.product?.name || 'Product'} - Thumbnail ${idx + 1}`}
										class="w-full rounded-radius object-cover"
										sizes="96px"
									/>
								{/key}
							{/if}
						</div>
					</Carousel.Item>
				{/each}
			</Carousel.Content>
			{#if images.length > 4}
				<div class="hidden sm:block">
					<Carousel.Previous class="-top-4 left-1/2 size-7 -translate-x-1/2 rotate-90 [&>svg]:size-3.5" />
					<Carousel.Next class="-bottom-4 left-1/2 size-7 -translate-x-1/2 rotate-90 [&>svg]:size-3.5" />
				</div>
			{/if}
		</Carousel.Root>
	</div>
	{/if}

	<!-- min-w-0: without it the flex item's floor is the carousel track's min-content width, which
	     Safari resolves to its 33,554,432px layout limit, so the picture vanishes and the page
	     scrolls sideways for miles. -->
	<div class="min-w-0 flex-1">
		<!-- Main Preview Image -->
		<Carousel.Root
			opts={{ loop: true }}
			setApi={(api) => {
				if (api) {
					mainCarouselApi = api
					api.on('select', () => {
						currentIndex = api.selectedScrollSnap()
					})
				}
			}}
			class="relative w-full"
		>
			<div class="relative">
			<Carousel.Content>
				{#each images as img, index}
					{@const youtubeId = getYoutubeId(img)}
					<Carousel.Item>
						<div
							data-vt-gallery-primary={index === currentIndex ? '' : undefined}
							class="sm:mb-5 sm:cursor-pointer"
							role="button"
							tabindex="0"
							onclick={() => showCarousel(img)}
							onkeydown={(e) => {
								// Handled here: focus moves into the gallery before the key's keypress, which
								// would otherwise press the gallery's close button.
								if (e.key !== 'Enter' && e.key !== ' ') return
								e.preventDefault()
								showCarousel(img)
							}}
						>
							<span class="sr-only">View full-screen gallery</span>
							{#if youtubeId}
								<YoutubeVideo id={youtubeId} />
							{:else if isVideoURL(img)}
								<!-- The same frame as a picture, filled edge to edge: a video shot in another shape is
								     cropped to the store's picture shape rather than drawn with bars beside it. -->
								<!-- Keyed on the address, so picking another colour loads that colour's video: a
								     changed source alone does not make a video element reload. Only the slide on
								     show fetches anything; the others wait behind their poster. -->
								{#key img}
									<div class="edp-gallery__frame relative overflow-hidden rounded-radius" style={frameStyle} in:fade>
										<video
											class="h-full w-full object-cover"
											muted
											playsinline
											{poster}
											preload={index === currentIndex ? 'metadata' : 'none'}
											use:slideVideo={{ active: index === currentIndex && displayCarousel === 'hidden', sound: soundOn === index && displayCarousel === 'hidden' }}
										>
											<source src={img} />
											Video not supported
										</video>
										{@render soundButton(index)}
									</div>
								{/key}
							{:else}
								<!-- Keyed so the image fully re-renders when a variant change swaps the image URL.
								     No hover zoom: clicking opens the full-screen gallery, which is the same
								     look-closer affordance without a lens following the cursor. -->
									{#key img}
									<!-- A local intro: it plays on the swap only, never on the page's first paint. -->
									<div class="edp-gallery__frame overflow-hidden rounded-radius" style={frameStyle} in:fade>
										<LazyImg
											src={img}
											alt={pictureAlt(img, index)}
											class="h-full w-full"
											sizes={GALLERY_IMAGE_SIZES}
											priority={index === 0}
											eager={preloadRest}
										/>
									</div>
								{/key}
							{/if}
						</div>
					</Carousel.Item>
				{/each}
			</Carousel.Content>
			{@render overlays()}
			{@render corner?.()}
			{#if stage}
				<!-- The picture's own box: the carousel less the space kept under the picture from sm. -->
				<div class="pointer-events-none absolute inset-x-0 bottom-0 top-0 sm:bottom-5">{@render stage()}</div>
			{/if}
			</div>
			<div class="hidden sm:block">
				<Carousel.Previous class="-left-4 size-7 [&>svg]:size-3.5" />
				<Carousel.Next class="-right-4 size-7 [&>svg]:size-3.5" />
			</div>

		</Carousel.Root>
	</div>
</div>

<!-- Fullscreen view. Mounted only while open, so use:dialog moves focus in, keeps Tab inside, closes
     on Escape and hands focus back to the page; the arrows step the pictures. -->
{#if displayCarousel !== 'hidden'}
<div
	transition:fade
	role="dialog"
	aria-modal="true"
	aria-label="Product pictures"
	tabindex="-1"
	use:dialog={hideCarousel}
	onkeydown={onGalleryKeydown}
	class="fixed left-0 top-0 z-[100] flex h-[100dvh] w-screen flex-col items-center justify-start overflow-hidden bg-black"
>
	<!-- A click outside the picture closes; the keyboard has Escape and the close button. -->
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div class="absolute left-0 top-0 h-full w-full" aria-hidden="true" onclick={hideCarousel}></div>

	<div class="relative mx-auto flex h-full w-full max-w-[1200px] items-center gap-4 py-[5vh] sm:px-4">
		<!-- Close button. Its own dark disc, since a picture can now reach the top edge. -->
		<Button
			variant="plain"
			size="icon"
			class="absolute right-2 top-4 z-30 rounded-full bg-black/50 text-white hover:border hover:border-primary hover:bg-white/10 sm:right-0"
			onclick={hideCarousel}
		>
			<X class="h-6 w-6" />
			<span class="sr-only">Close</span>
		</Button>

		<!-- Main carousel -->
		<div class="h-full flex-1 overflow-hidden">
			<Carousel.Root
				opts={{ loop: true, startIndex: currentIndex }}
				setApi={(api) => {
					if (api) {
						carouselApi = api
						api.on('select', () => {
							currentIndex = api.selectedScrollSnap()
							selectedImage = carouselImages[currentIndex]
						})
					}
				}}
				class="relative h-full w-full [&>div]:h-full"
			>
				<Carousel.Content class="h-full">
					{#each carouselImages || [] as img, index (index)}
						{@const youtubeId = getYoutubeId(img)}
						<Carousel.Item>
							<div class="edp-lightbox__slide flex h-full items-center">
								{#if youtubeId}
									<YoutubeVideo id={youtubeId} rounded />
								{:else if isVideoURL(img)}
									<!-- Fitted whole across the slide, as the pictures are here: a phone-shot video fills
									     a phone's width, and nothing of it is cropped. -->
									<!-- The full-screen view is where a shopper watches: the player's own controls are
									     always here, to pause, seek and go full screen. -->
									<div class="relative h-full w-full">
										<video
											class="h-full w-full object-contain"
											muted
											playsinline
											{poster}
											preload={index === currentIndex ? 'metadata' : 'none'}
											use:slideVideo={{ active: index === currentIndex, sound: soundOn === index && displayCarousel !== 'hidden', controls: true }}
										>
											<source src={img} />
											Video not supported
										</video>
										{@render soundButton(index)}
									</div>
								{:else}
									<LazyImg
										src={img}
										alt={pictureAlt(img, index)}
										class="h-full w-full object-center"
									/>
								{/if}
							</div>
						</Carousel.Item>
					{/each}
				</Carousel.Content>
			</Carousel.Root>
		</div>

		<!-- Thumbnails on the right -->
		{#if carouselImages?.length > 0}
			<div class="hidden h-full min-w-[160px] max-w-[160px] flex-none items-center gap-2 overflow-y-auto py-2 scrollbar-thin md:flex md:flex-col">
				{#each carouselImages || [] as img, i}
					{@const youtubeId = getYoutubeId(img)}
					<Button
						variant="ghost"
						style="aspect-ratio: {aspectWidth}/{aspectHeight};"
						class="relative h-24  overflow-hidden rounded-radius p-0 {currentIndex === i
							? 'ring-2 ring-primary ring-offset-2 ring-offset-black'
							: ''}"
						onclick={() => {
							if (carouselApi) {
								carouselApi.scrollTo(i)
								currentIndex = i
								selectedImage = img
							}
						}}
					>
						{#if youtubeId}
							<!-- A video's thumbnail: a play mark, not YouTube's poster, so nothing loads from YouTube
							     until the shopper plays it (youtube-video.svelte). -->
							<span class="flex aspect-square h-full w-full items-center justify-center bg-muted text-foreground" aria-hidden="true">
								<Play class="size-5" />
							</span>
						{:else if isVideoURL(img)}
							<video height="100%" width="100%" class="aspect-square rounded-radius" muted playsinline preload="metadata" use:slideVideo={false}>
								<source src={img} />
								Video not supported
							</video>
						{:else}
							<!-- Lightbox rail buttons are h-24 (96px) with a square-ish aspect ratio. -->
							<LazyImg
								src={img}
								alt={`${page.data?.product?.title || page.data?.product?.name || 'Product'} - Gallery Thumbnail ${i + 1}`}
								class="h-full w-full rounded-radius object-contain"
								sizes="96px"
							/>
						{/if}
					</Button>
				{/each}
			</div>
		{/if}
	</div>
</div>
{/if}

<style>
	/* Refined Editorial — default theme only. Clean gallery: warm media wells,
	   editorial radius, hairline thumbnail borders (selected keeps primary). */
	:global([data-theme='default'] .edp-gallery .rounded-radius) {
		border-radius: var(--ed-radius);
	}

	:global([data-theme='default'] .edp-gallery .border-muted) {
		border-color: var(--ed-line);
	}

	/* LazyImg draws its own ratio box; the frame's ratio (the shop's) wins, as on the cards. */
	.edp-gallery__frame :global(> .w-full) {
		height: 100%;
	}

	.edp-gallery__frame :global(img) {
		object-fit: var(--product-image-fit, contain);
	}

	/* Full screen, a picture takes the whole slide, fitted whole, whatever its own shape. LazyImg's
	   box keeps the store's ratio (square by default), which shrank a portrait photo into the top
	   of a phone screen. With both sides set, that ratio no longer applies. */
	.edp-lightbox__slide :global(> div) {
		height: 100%;
	}

	/* A phone shows the picture edge to edge, the product before the page's margins. */
	@media (max-width: 639px) {
		:global([data-theme='default']) .edp-gallery {
			margin-inline: calc(-1 * var(--container-gutter));
		}

		:global([data-theme='default']) .edp-gallery .edp-gallery__frame {
			border-radius: 0;
		}
	}

	/* Bottom-left, the tag over the rating. On a phone it stops short of the "similar" button in the
	   opposite corner (product-gallery-section.svelte), 46px wide and 12px in. */
	.edp-gallery__marks {
		position: absolute;
		left: 12px;
		right: 70px;
		bottom: 12px;
		z-index: 2;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 6px;
		pointer-events: none;
	}

	.edp-gallery__marks > :global(*) {
		pointer-events: auto;
	}

	@media (min-width: 640px) {
		.edp-gallery__marks {
			right: 12px;
		}
	}

	.edp-gallery__badge,
	.edp-gallery__rating {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		max-width: 100%;
		padding: 4px 8px;
		background: hsl(var(--card) / 0.92);
		color: hsl(var(--foreground));
		font-size: var(--type-dense, 0.8125rem);
		font-weight: 600;
		line-height: 1.2;
	}

	.edp-gallery__badge {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		border-radius: max(0px, calc(var(--radius) - 4px));
	}

	.edp-gallery__rating {
		min-height: 28px;
		border-radius: 999px;
		font-variant-numeric: tabular-nums;
		transition: transform var(--motion-fast) var(--motion-ease);
	}

	/* From 640px each slide keeps a 20px margin under its picture (`sm:mb-5`); the marks stay on the
	   picture, not on that margin. */
	@media (min-width: 640px) {
		.edp-gallery .edp-gallery__marks {
			bottom: 32px;
		}
	}

	.edp-gallery__rating svg {
		color: hsl(var(--warning));
	}

	.edp-gallery__rating-count {
		font-weight: 500;
		color: hsl(var(--muted-foreground));
	}

	.edp-gallery__rating:active {
		transform: scale(0.96);
	}

	@media (prefers-reduced-motion: reduce) {
		.edp-gallery__rating:active {
			transform: none;
		}
	}
</style>
