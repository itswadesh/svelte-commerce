<script lang="ts">
	/**
	 * Playground's missing page: the toy box tipped over. The number is three toy blocks, each digit on
	 * its own chunky block with an ink outline and a hard shadow, tilted and tumbling in one after the
	 * other; under them a short "Oops", the way back as a fat pill search and the shop's rooms as pill
	 * buttons. Drawn by the error pages when the resolved theme's layout is Playground
	 * (resolveStorefrontTheme), never from its colours. No imports, as the shared ThemeNotFound: a
	 * theme's parts are a manual chunk (vite.config.ts).
	 */
	let { product = false, categories = 'Categories' }: { product?: boolean; categories?: string } = $props()
</script>

<section class="tnf pg-missing" aria-labelledby="pg-missing-title">
	<p class="tnf__code pg-missing__blocks" aria-hidden="true">
		<span class="pg-missing__block">4</span><span class="pg-missing__block">0</span><span class="pg-missing__block">4</span>
	</p>
	<p class="pg-missing__oops" aria-hidden="true">Oops!</p>
	<h1 id="pg-missing-title" class="tnf__title pg-missing__title">{product ? 'This toy has left the toy box' : 'This page wandered off to play'}</h1>
	<p class="tnf__lede pg-missing__lede">
		{product ? 'It may have sold out or been taken down. Search for something just as fun.' : 'The link may be mistyped, or the page has moved. Search for it, or hop back in below.'}
	</p>
	<form class="tnf__search pg-missing__search" action="/products" method="GET" role="search">
		<input class="tnf__input" type="search" name="search" aria-label="Search for products" placeholder="Search for products" enterkeyhint="search" required />
		<button class="tnf__btn tnf__btn--primary" type="submit">Search</button>
	</form>
	<nav class="tnf__links pg-missing__links" aria-label="Ways back">
		<a class="tnf__link pg-missing__link pg-missing__link--main" href="/products">Shop all products</a>
		<a class="tnf__link pg-missing__link" href="/categories">{categories}</a>
		<a class="tnf__link pg-missing__link" href="/">Home</a>
		<a class="tnf__link pg-missing__link" href="/contact-us">Contact us</a>
	</nav>
</section>
