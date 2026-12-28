<script lang="ts">
	/**
	 * Hearth's missing page: an empty arched alcove drawn in a terracotta line, with a low shelf and
	 * one small vase, the number set in a light serif inside the arch, and the way back as a search
	 * and two links. Drawn by the error pages when the resolved theme's layout is Hearth
	 * (resolveStorefrontTheme), never from its colours.
	 */
	let { product = false } = $props()
</script>

<section class="tnf he-missing" aria-labelledby="he-missing-title">
	<div class="he-missing__alcove" aria-hidden="true">
		<svg viewBox="0 0 200 240" focusable="false">
			<path class="he-draw" d="M30 228 V100 A70 70 0 0 1 170 100 V228" />
			<path class="he-draw he-draw--late" d="M18 228 H182" />
			<path class="he-draw he-draw--late" d="M52 176 H148" />
			<path class="he-draw he-draw--last" d="M128 176 V166 Q122 158 128 148 H140 Q146 158 140 166 V176" />
		</svg>
		<p class="tnf__code he-missing__code"><span>404</span></p>
	</div>
	<h1 id="he-missing-title" class="tnf__title he-missing__title">{product ? 'This piece has left the room' : 'This room is empty'}</h1>
	<p class="tnf__lede he-missing__lede">Search for what you had in mind, or walk back through the shop.</p>
	<form class="tnf__search he-missing__search" action="/products" method="GET" role="search">
		<input type="search" name="search" aria-label="Search the shop" placeholder="Search the shop" enterkeyhint="search" required />
		<button class="tnf__btn" type="submit">Search</button>
	</form>
	<nav class="tnf__links he-missing__links" aria-label="Ways back">
		<a class="tnf__link" href="/products">See every piece</a>
		<a class="tnf__link" href="/">Back to the home page</a>
	</nav>
</section>
