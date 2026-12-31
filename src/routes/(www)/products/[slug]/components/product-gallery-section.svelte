<script lang="ts">
	import { ImageOff } from '@lucide/svelte'
	import { page } from '$app/state'
	import { useProductState } from '$lib/core/composables/index.js'
	import * as Drawer from '$lib/components/ui/drawer/index.js'
	import * as Carousel from '$lib/components/ui/carousel/index.js'
	import ProductGallery, { GALLERY_IMAGE_SIZES } from './product-gallery.svelte'
	import { lazyImgSrcset } from '$lib/core/components/image/lazy-img.svelte'
	import ShareButton from '$lib/core/components/plugins/share-button.svelte'
	import ProductCard from '$lib/components/product-catalogue/product-card.svelte'
	import { getImageCDNUrl } from '$lib/core/utils/image-cdn'
	import { chosenPack, packGallery, packPhotosOf } from '$lib/product/packs.svelte'
	import Product3dLauncher from '$lib/components/product-3d/product-3d-launcher.svelte'
	import type { ProductView } from '$lib/product/views-3d'

	const productState = useProductState()
	// Each choice shows only its own pictures: a chosen pack with a photo shows that photo alone, and
	// Single shows the variant's (or product's) pictures without any pack's photo among them.
	const pack = $derived(chosenPack(String(page.data?.product?.id ?? ''), productState.selectedVariant))
	const packPhotos = $derived(packPhotosOf(page.data?.product?.variants))
	const singleImages = $derived(packGallery(null, productState.productImagesArray || [], packPhotos))
	const galleryImages = $derived(pack ? packGallery(pack, singleImages, packPhotos) : singleImages)
	// The LCP element is the first gallery image, and it sits deep in the document (~246KB on jws,
	// behind the inlined style block), so the parser did not request it until ~1.2s after TTFB even
	// though the image itself costs far less than that to transfer. The delay is discovery, not bytes.
	// SvelteKit emits svelte:head content near the top of the head, ahead of the inline CSS, so the
	// preload scanner sees this almost immediately and starts the fetch while the document streams.
	//
	// NOTE: keep literal markup tags out of this comment. vite-preprocess scans the component text
	// for a style tag and will treat everything after one as CSS, which breaks the build.
	//
	// Measured on jws, identical local build with only this tag toggled (Pixel 5 / 4x CPU / Slow 4G):
	//   without preload  LCP image request starts 1615ms after TTFB
	//   with preload     LCP image request starts   48ms after TTFB
	//
	// The preload MUST resolve to the file the gallery's main image renders, or the browser downloads
	// it twice: href is its src (getImageCDNUrl(src, 1280, 0), the cdnW/h defaults LazyImg uses for an
	// auto-sized image), and imagesrcset/imagesizes are the srcset and sizes it emits. LazyImg emits a
	// srcset only through an active image CDN; without one, href alone matches its plain src.
	const videoURLRegex = /mp4$|webm$/
	// The product's own 3D model or 360° photos (GoCommerce ext/product-3d), read with the page; none
	// while the store has the plugin off.
	const views3d = $derived<ProductView[]>(Array.isArray(page.data?.views3d) ? page.data.views3d : [])
	const firstPhoto = $derived.by(() => {
		const first = galleryImages.find((img) => !videoURLRegex.test(img) && !/youtube\.com|youtu\.be/.test(img))
		return first ? getImageCDNUrl(first, 1280, 0) : ''
	})
	const lcpImage = $derived.by(() => {
		const first = singleImages[0]
		if (!first || videoURLRegex.test(first) || /youtube\.com|youtu\.be/.test(first)) return null
		const srcset = page.data?.store?.plugins?.imageCdn?.active ? lazyImgSrcset(first) : ''
		return {
			href: getImageCDNUrl(first, 1280, 0),
			srcset: srcset || undefined,
			sizes: srcset ? GALLERY_IMAGE_SIZES : undefined
		}
	})
</script>

<svelte:head>
	{#if lcpImage}
		<link rel="preload" as="image" fetchpriority="high" href={lcpImage.href} imagesrcset={lcpImage.srcset} imagesizes={lcpImage.sizes} />
	{/if}
</svelte:head>

{#snippet viewStage()}
	<Product3dLauncher
		views={views3d}
		variantId={productState.selectedVariant?.id ?? null}
		title={page.data?.product?.title || page.data?.product?.name || ''}
		photo={firstPhoto}
	/>
{/snippet}

<div class="relative">
	{#if page?.data?.store?.plugins?.socialSharingButtons}
		<div
			class="edp-gallery-float edp-share absolute right-3 top-3 z-10 block rounded-full bg-card shadow-z-1 max-md:[&_button]:min-h-11 max-md:[&_button]:min-w-11"
		>
			<ShareButton productName={page.data?.product?.title} productImage={page.data?.product?.thumbnail} url={page?.url?.href} />
		</div>
	{/if}
	{#if productState.productImagesArray?.length > 0}
		<div class="relative">
			<ProductGallery images={galleryImages} focus={pack?.image?.trim() || ''} stage={views3d.length ? viewStage : undefined}>
				{#snippet corner()}
					{#if productState.productsOfSameCategory?.length}
						<!-- Phones only: 12px in from the picture's bottom corner, level with the rating
						     opposite, and the same size as the share button above it. -->
						<button
							type="button"
							class="edp-gallery-float absolute bottom-3 right-3 z-[2] grid size-[46px] place-items-center rounded-full bg-card text-foreground shadow-z-1 transition-transform duration-fast active:scale-95 sm:hidden"
							onclick={() => (productState.showSimilarDrawer = true)}
						>
							<svg
								class="[&>*]:stroke-[1.2]"
								xmlns="http://www.w3.org/2000/svg"
								width="1em"
								height="1em"
								fill="none"
								viewBox="0 0 20 20"
								stroke="none"
								style="height: 20px; width: 20px;"
								><g stroke="currentColor" stroke-width="1.5" clip-path="url(#icon-ymal_svg__a)"
									><rect width="8.9" height="13.7" x="5.55" y="3.15" rx="1.25"></rect><path
										stroke-linecap="round"
										stroke-linejoin="round"
										d="m14.4 6.4 4 1.2-4 8.8M5.6 6.4l-4 1.2 4 8.8"
									></path></g
								><defs><clipPath id="icon-ymal_svg__a"><path fill="#fff" d="M0 0h19.2v19.2H0z"></path></clipPath></defs></svg
							>
							<span class="sr-only">View similar</span>
						</button>
					{/if}
				{/snippet}
			</ProductGallery>
		</div>

		<Drawer.Root direction="bottom" bind:open={productState.showSimilarDrawer}>
			<Drawer.Content class="">
				<Drawer.Header class="text-left">
					<Drawer.Title>You may also like</Drawer.Title>
				</Drawer.Header>
				{#if productState.productsOfSameCategory?.length}
					<Carousel.Root class="px-4">
						<Carousel.Content>
							{#each productState.productsOfSameCategory as product}
								<Carousel.Item
									class="basis-1/2"
									onclick={() => {
										productState.showSimilarDrawer = false
									}}
								>
									<ProductCard {product} />
								</Carousel.Item>
							{/each}
						</Carousel.Content>
					</Carousel.Root>
				{/if}
			</Drawer.Content>
		</Drawer.Root>
	{:else}
		<!-- A product with no media used to render nothing at all, leaving the whole left column of the
		     page blank beside the buy box. Reserve the same square the gallery would occupy and say
		     plainly that there is no photograph, rather than letting the layout look broken. -->
		<div
			class="flex aspect-square w-full flex-col items-center justify-center gap-2 rounded-lg border bg-muted text-muted-foreground"
			data-testid="product-image"
		>
			<ImageOff class="h-8 w-8" aria-hidden="true" />
			<p class="text-sm">No photo of this product yet</p>
		</div>
	{/if}
</div>

<style>
	/* Refined Editorial — default theme only. */
	:global([data-theme='default'] .edp-gallery-float) {
		background: var(--ed-surface);
		border: 1px solid var(--ed-line);
	}

	/* On a phone the default theme's picture runs past the page's margins (product-gallery.svelte),
	   so the share button moves out with it: 12px in from the picture's corner, like the badge. */
	@media (max-width: 639px) {
		:global([data-theme='default']) .edp-share {
			right: calc(12px - var(--container-gutter));
		}
	}
</style>
