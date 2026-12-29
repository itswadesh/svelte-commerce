<script lang="ts">
	/**
	 * Circuit's missing page: a readout panel on a fine measuring grid, the number set in figures
	 * inside a framed display with a blue status line, the title plain, and the way back as one
	 * search field and two links. Drawn by the error pages when the resolved theme's layout is
	 * Circuit (resolveStorefrontTheme), never from its colours.
	 */
	let { product = false } = $props()
</script>

<section class="tnf ci-missing" aria-labelledby="ci-missing-title">
	<div class="ci-missing__panel">
		<p class="ci-missing__status" aria-hidden="true"><span class="ci-missing__dot"></span><span>Status</span><span>Not found</span></p>
		<p class="tnf__code ci-missing__code">404</p>
		<h1 id="ci-missing-title" class="tnf__title ci-missing__title">{product ? 'This product is no longer in the catalogue' : 'This page is not in the catalogue'}</h1>
		<p class="tnf__lede ci-missing__lede">Search for the product or part you had in mind, or start again from the shop.</p>
		<form class="tnf__search ci-missing__search" action="/products" method="GET" role="search">
			<input type="search" name="search" aria-label="Search the shop" placeholder="Search the shop" enterkeyhint="search" required />
			<button class="tnf__btn" type="submit">Search</button>
		</form>
		<nav class="tnf__links ci-missing__links" aria-label="Ways back">
			<a class="tnf__link" href="/products">Shop everything</a>
			<a class="tnf__link" href="/">Home</a>
		</nav>
	</div>
</section>
