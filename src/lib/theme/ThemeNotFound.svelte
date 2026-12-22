<script lang="ts">
	/**
	 * The missing page the premium themes share (each theme's components.ts exports it). One
	 * markup, so the recovery tools are the same everywhere: a search onto /products, the shop and
	 * a way back, and links to home, the categories and contact. The look is the theme's: its
	 * styles.css dresses the tnf__* hooks under [data-layout='<id>']. The Tailwind classes here are
	 * only the base a theme builds on, drawn from the store's tokens, so the page is right even
	 * before a theme adds anything. No <style> block: the component is loaded only for the stores
	 * that show the theme, and its styles have to be in the page on the first paint.
	 */
	//
	// No imports on purpose. The themes' parts are manual chunks (vite.config.ts), and Rollup pulls a
	// manual chunk's dependencies into it: importing the taxonomy (and through it the store config) or
	// $app/navigation here moved them into a theme's chunk and broke the server build. So the
	// categories label comes in as a prop, and the way back is plain history and location.
	let { product = false, categories = 'Categories' }: { product?: boolean; categories?: string } = $props()

	function goBack() {
		if (history.length > 1) history.back()
		else location.assign(product ? '/products' : '/')
	}

	const btn =
		'tnf__btn inline-flex min-h-11 items-center justify-center rounded-md px-5 text-sm font-medium transition-[transform,opacity] duration-200 ease-out hover:opacity-90 active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none motion-reduce:active:scale-100'
	const link =
		'tnf__link relative inline-flex min-h-11 items-center px-2 text-foreground underline-offset-4 transition-opacity duration-200 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'
</script>

<section
	class="tnf flex min-h-[calc(100vh-12rem)] flex-col items-center justify-center px-5 py-16 text-center text-foreground motion-safe:duration-300 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2"
	aria-labelledby="tnf-title"
>
	<p class="tnf__code m-0 [font-family:var(--font-heading)] text-6xl font-bold leading-none text-primary sm:text-7xl" aria-hidden="true">404</p>
	<h1 id="tnf-title" class="tnf__title mx-auto mt-5 max-w-[24ch] [font-family:var(--font-heading)] text-2xl font-semibold leading-tight sm:text-3xl">
		{product ? 'This product is no longer here' : "We can't find that page"}
	</h1>
	<p class="tnf__lede mx-auto mt-3 max-w-[42ch] text-base text-muted-foreground">
		{product
			? 'It may have sold out or been taken down. Search for something like it, or keep shopping.'
			: 'The link may be mistyped, or the page has moved. Search for what you wanted, or pick a way back.'}
	</p>

	<form class="tnf__search mx-auto mt-8 flex w-full max-w-md gap-2" action="/products" method="GET" role="search">
		<input
			class="tnf__input h-11 min-w-0 flex-1 rounded-md border border-input bg-background px-4 text-base text-foreground placeholder:text-muted-foreground transition-[border-color] duration-200 focus-visible:border-ring focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
			type="search"
			name="search"
			aria-label="Search for products"
			placeholder="Search for products"
			enterkeyhint="search"
			required
		/>
		<button class="{btn} tnf__btn--primary tnf__submit shrink-0 bg-primary text-primary-foreground" type="submit">Search</button>
	</form>

	<div class="tnf__actions mt-6 flex w-full max-w-md flex-col gap-3 sm:w-auto sm:flex-row sm:justify-center">
		<a class="{btn} tnf__btn--primary bg-primary text-primary-foreground" href="/products">Shop all products</a>
		<button class="{btn} tnf__btn--ghost border border-input bg-background text-foreground" type="button" onclick={goBack}>Go back</button>
	</div>

	<nav class="tnf__links mt-6 flex flex-wrap justify-center gap-x-2 gap-y-1 text-sm" aria-label="Ways back">
		<a class={link} href="/">Home</a>
		<a class={link} href="/categories">{categories}</a>
		<a class={link} href="/contact-us">Contact us</a>
	</nav>
</section>
