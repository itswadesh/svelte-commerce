<script lang="ts">
	/**
	 * Ribbon's missing page: a gift tag on a string, the number set in the serif inside it, a ribbon
	 * line under the title and the way back as one search field and two links. Drawn by the error
	 * pages when the resolved theme's layout is Ribbon (resolveStorefrontTheme), never from its colours.
	 */
	let { product = false } = $props()
</script>

<section class="tnf rb-missing" aria-labelledby="rb-missing-title">
	<div class="rb-missing__tag" aria-hidden="true">
		<span class="rb-missing__eyelet"></span>
		<p class="tnf__code rb-missing__code">404</p>
		<span class="rb-missing__to">Not found</span>
	</div>
	<h1 id="rb-missing-title" class="tnf__title rb-missing__title">{product ? 'This gift is no longer in the shop' : 'We could not find this page'}</h1>
	<p class="tnf__lede rb-missing__lede">Search for what you had in mind, or start again from the shop.</p>
	<form class="tnf__search rb-missing__search" action="/products" method="GET" role="search">
		<input type="search" name="search" aria-label="Search the shop" placeholder="Search the shop" enterkeyhint="search" required />
		<button class="tnf__btn" type="submit">Search</button>
	</form>
	<nav class="tnf__links rb-missing__links" aria-label="Ways back">
		<a class="tnf__link" href="/products">Shop everything</a>
		<a class="tnf__link" href="/">Home</a>
	</nav>
</section>
