<script lang="ts">
	/**
	 * Market Day's missing page: an empty shelf. The number sits on a shelf-edge price tag (a punched
	 * hole, "Aisle" over it, a dashed tear line), the shelf itself is a green rule under it, and the
	 * way back is a full-width search and the aisles as big tap targets. Drawn by the error pages
	 * when the resolved theme's layout is Market Day (resolveStorefrontTheme), never from its colours.
	 * No imports, as the shared ThemeNotFound: a theme's parts are a manual chunk (vite.config.ts).
	 */
	let { product = false, categories = 'Categories' }: { product?: boolean; categories?: string } = $props()
</script>

<section class="tnf md-missing" aria-labelledby="md-missing-title">
	<div class="md-missing__shelf" aria-hidden="true">
		<p class="tnf__code md-missing__tag">
			<span class="md-missing__aisle">Aisle</span>
			<span class="md-missing__code">404</span>
			<span class="md-missing__tear">Shelf empty</span>
		</p>
	</div>
	<h1 id="md-missing-title" class="tnf__title md-missing__title">{product ? 'This item is off the shelf' : 'This aisle is empty'}</h1>
	<p class="tnf__lede md-missing__lede">
		{product ? 'It may have sold out or been taken down. Search for something like it.' : 'The link may be mistyped, or the page has moved. Search, or pick an aisle below.'}
	</p>
	<form class="tnf__search md-missing__search" action="/products" method="GET" role="search">
		<input class="tnf__input" type="search" name="search" aria-label="Search products" placeholder="Search products" enterkeyhint="search" required />
		<button class="tnf__btn tnf__btn--primary" type="submit">Search</button>
	</form>
	<nav class="tnf__links md-missing__aisles" aria-label="Ways back">
		<a class="tnf__link md-missing__aisle-link md-missing__aisle-link--main" href="/products">Shop all products</a>
		<a class="tnf__link md-missing__aisle-link" href="/categories">{categories}</a>
		<a class="tnf__link md-missing__aisle-link" href="/">Home</a>
		<a class="tnf__link md-missing__aisle-link" href="/contact-us">Contact us</a>
	</nav>
</section>
