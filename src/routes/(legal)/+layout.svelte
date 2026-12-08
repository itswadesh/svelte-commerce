<script lang="ts">
	import { setCartState, setWishlistState } from '$lib/core/stores/index.js'
	import type { Snippet } from 'svelte'
	import Nav from '$lib/components/nav/nav.svelte'
	import Footer from '$lib/components/common/footer.svelte'
	let { children }: { children: Snippet } = $props()

	setCartState()
	setWishlistState()
</script>

<a
	href="#main"
	class="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-skip focus:rounded focus:bg-background focus:p-3 focus:shadow"
>
	Skip to main content
</a>
<Nav />

<main id="main" class="min-h-screen">
	{@render children()}
</main>
<Footer />
