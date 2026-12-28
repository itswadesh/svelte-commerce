<script lang="ts">
	/**
	 * Garnet's missing page: an open ring box. A wine panel with the facet lines and the inset
	 * hairline frame of Garnet's drawn opening, the number in condensed cream capitals with a gold
	 * rule under it, one square search field with a wine button, and two ways back in spaced
	 * capitals. Drawn by the error pages when the resolved theme's layout is Garnet
	 * (resolveStorefrontTheme), never from its colours. No imports: see ThemeNotFound.svelte.
	 */
	let { product = false } = $props()
</script>

<section class="tnf gn-missing" aria-labelledby="gn-missing-title">
	<div class="gn-missing__box">
		<p class="gn-missing__code" aria-hidden="true"><span>404</span></p>
		<h1 id="gn-missing-title" class="tnf__title gn-missing__title">{product ? 'This piece has left the case' : 'This page is not in the case'}</h1>
		<p class="tnf__lede gn-missing__lede">
			{product ? 'It may have sold, or been taken out of the collection. Search for one like it.' : 'The link may be mistyped, or the page has moved. Search for what you had in mind.'}
		</p>
		<form class="tnf__search gn-missing__search" action="/products" method="GET" role="search">
			<input type="search" name="search" aria-label="Search the collection" placeholder="Search pieces" enterkeyhint="search" required />
			<button class="tnf__btn" type="submit">Search</button>
		</form>
		<nav class="tnf__links gn-missing__links" aria-label="Ways back">
			<a class="tnf__link" href="/products">See every piece</a>
			<a class="tnf__link" href="/">Home</a>
		</nav>
	</div>
</section>
