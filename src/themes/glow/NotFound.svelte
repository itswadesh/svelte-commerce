<script lang="ts">
	/**
	 * Glow's missing page: a pocket mirror. A round blush compact with a soft plum halo holds the
	 * number in the serif, under it the title, a pill search field with its button inside it, and
	 * the way back as three pill steps, as a routine is laid out. Drawn by the error pages when the
	 * resolved theme's layout is Glow (resolveStorefrontTheme), never from its colours. No imports:
	 * see ThemeNotFound.svelte.
	 */
	let { product = false } = $props()
</script>

<section class="tnf gl-missing" aria-labelledby="gl-missing-title">
	<div class="gl-missing__mirror" aria-hidden="true"><span>404</span></div>
	<h1 id="gl-missing-title" class="tnf__title gl-missing__title">{product ? 'This one is no longer on the shelf' : 'We could not find that page'}</h1>
	<p class="tnf__lede gl-missing__lede">
		{product ? 'It may have sold out or been taken down. Search for something like it.' : 'The link may be mistyped, or the page has moved. Search, or take one of the ways back.'}
	</p>
	<form class="tnf__search gl-missing__search" action="/products" method="GET" role="search">
		<input type="search" name="search" aria-label="Search the shop" placeholder="Search the shop" enterkeyhint="search" required />
		<button class="tnf__btn" type="submit">Search</button>
	</form>
	<nav class="tnf__links gl-missing__links" aria-label="Ways back">
		<a class="tnf__link" href="/products"><span aria-hidden="true">1</span>Shop everything</a>
		<a class="tnf__link" href="/categories"><span aria-hidden="true">2</span>Categories</a>
		<a class="tnf__link" href="/"><span aria-hidden="true">3</span>Home</a>
	</nav>
</section>
