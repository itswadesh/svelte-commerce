<script lang="ts">
	/**
	 * Heirloom's missing page: an empty, open vitrine drawn in gold lines, the number engraved
	 * between hairlines, and the way back as a search and two links. Drawn by the error pages when
	 * the resolved theme's layout is Heirloom (resolveStorefrontTheme), never from its colours.
	 */
	let { product = false } = $props()
</script>

<section class="tnf hl-missing" aria-labelledby="hl-missing-title">
	<svg class="hl-missing__case" viewBox="0 0 160 96" aria-hidden="true" focusable="false">
		<path class="hl-draw" d="M20 52 L80 30 L140 52" />
		<path class="hl-draw" d="M20 52 V82 H140 V52" />
		<path class="hl-draw" d="M20 52 H140" />
		<path class="hl-draw hl-draw--late" d="M64 66 Q80 58 96 66" />
		<circle class="hl-draw hl-draw--late" cx="80" cy="70" r="3" />
	</svg>
	<p class="tnf__code hl-missing__code"><span>404</span></p>
	<h1 id="hl-missing-title" class="tnf__title hl-missing__title">{product ? 'This piece is no longer on show' : 'This page is not in the collection'}</h1>
	<p class="tnf__lede hl-missing__lede">Search for what you had in mind, or step back into the shop.</p>
	<form class="tnf__search hl-missing__search" action="/products" method="GET" role="search">
		<input type="search" name="search" aria-label="Search the collection" placeholder="Search the collection" enterkeyhint="search" required />
		<button type="submit">Search</button>
	</form>
	<nav class="tnf__links hl-missing__links" aria-label="Ways back">
		<a href="/products">View all pieces</a>
		<span aria-hidden="true">&middot;</span>
		<a href="/">Back to the home page</a>
	</nav>
</section>
