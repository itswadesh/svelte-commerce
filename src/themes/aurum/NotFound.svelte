<script lang="ts">
	let { product = false } = $props()
</script>

<section class="tnf au-missing">
	<span>404</span>
	<h1 class="tnf__title">{product ? 'Piece unavailable' : 'Page not found'}</h1>
	<p class="tnf__lede">Try a different search or browse the collection.</p>
	<form action="/products" role="search">
		<input type="search" name="search" aria-label="Search jewellery" placeholder="Search jewellery" required />
		<button class="au-btn" type="submit">Search</button>
	</form>
	<a href="/products">Shop all</a>　<a href="/">Back home</a>
</section>
