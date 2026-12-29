<script lang="ts">
	/**
	 * Runway's missing page: a lookbook page with no picture, the number set as a giant
	 * headline in heavy capitals, a ruled line of small capitals, and the
	 * way back as one search bar and two links. Drawn by the error pages when the resolved theme's
	 * layout is Runway (resolveStorefrontTheme), never from its colours.
	 */
	let { product = false } = $props()
</script>

<section class="tnf rw-missing" aria-labelledby="rw-missing-title">
	<p class="rw-missing__rule" aria-hidden="true"><span>Look</span><span>Not found</span></p>
	<p class="tnf__code rw-missing__code"><span>404</span></p>
	<h1 id="rw-missing-title" class="tnf__title rw-missing__title">{product ? 'This piece is no longer on the rail' : 'This page is not on the rail'}</h1>
	<p class="tnf__lede rw-missing__lede">Search for what you had in mind, or start again from the shop.</p>
	<form class="tnf__search rw-missing__search" action="/products" method="GET" role="search">
		<input type="search" name="search" aria-label="Search the shop" placeholder="Search the shop" enterkeyhint="search" required />
		<button class="tnf__btn" type="submit">Search</button>
	</form>
	<nav class="tnf__links rw-missing__links" aria-label="Ways back">
		<a class="tnf__link" href="/products">Shop everything</a>
		<a class="tnf__link" href="/">Home</a>
	</nav>
</section>
