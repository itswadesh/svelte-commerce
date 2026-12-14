<script lang="ts">
	import { sectionPicture } from '$lib/core/utils/image-cdn'

	/**
	 * A preload, in the server-rendered head, for the picture a composed page opens on. The <img> is
	 * already eager and high priority, but it sits under the whole head and the header, so a phone on
	 * mobile data only asks for it once the parser gets there. The links name the same renditions and
	 * sizes as the <picture>, split at the same 767px, so the browser fetches exactly the one it shows.
	 */
	let { image, mobileImage = '', sizes }: { image: string; mobileImage?: string; sizes: string } = $props()

	const pic = $derived(sectionPicture(image))
	const phone = $derived(image && mobileImage && mobileImage !== image ? sectionPicture(mobileImage) : null)
</script>

<svelte:head>
	{#if phone}
		<link rel="preload" as="image" media="(max-width: 767px)" href={phone.src} imagesrcset={phone.srcset} imagesizes="100vw" fetchpriority="high" />
		<link rel="preload" as="image" media="(min-width: 768px)" href={pic.src} imagesrcset={pic.srcset} imagesizes={sizes} fetchpriority="high" />
	{:else if image}
		<link rel="preload" as="image" href={pic.src} imagesrcset={pic.srcset} imagesizes={sizes} fetchpriority="high" />
	{/if}
</svelte:head>
