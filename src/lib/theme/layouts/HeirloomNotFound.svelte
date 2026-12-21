<script lang="ts">
	/**
	 * Heirloom's missing page: an empty, open vitrine drawn in gold lines, the number engraved
	 * between hairlines, and the way back as a search and two links. Drawn by the error pages when
	 * the resolved theme's layout is Heirloom (resolveStorefrontTheme), never from its colours.
	 */
	let { product = false } = $props()
</script>

<section class="hl-missing" aria-labelledby="hl-missing-title">
	<svg class="hl-missing__case" viewBox="0 0 160 96" aria-hidden="true" focusable="false">
		<path class="hl-draw" d="M20 52 L80 30 L140 52" />
		<path class="hl-draw" d="M20 52 V82 H140 V52" />
		<path class="hl-draw" d="M20 52 H140" />
		<path class="hl-draw hl-draw--late" d="M64 66 Q80 58 96 66" />
		<circle class="hl-draw hl-draw--late" cx="80" cy="70" r="3" />
	</svg>
	<p class="hl-missing__code"><span>404</span></p>
	<h1 id="hl-missing-title" class="hl-missing__title">{product ? 'This piece is no longer on show' : 'This page is not in the collection'}</h1>
	<p class="hl-missing__lede">Search for what you had in mind, or step back into the shop.</p>
	<form class="hl-missing__search" action="/products" method="GET" role="search">
		<input type="search" name="search" aria-label="Search the collection" placeholder="Search the collection" enterkeyhint="search" required />
		<button type="submit">Search</button>
	</form>
	<nav class="hl-missing__links" aria-label="Ways back">
		<a href="/products">View all pieces</a>
		<span aria-hidden="true">&middot;</span>
		<a href="/">Back to the home page</a>
	</nav>
</section>

<style>
	.hl-missing {
		display: flex;
		min-height: calc(100vh - 12rem);
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.25rem;
		padding: 4rem 1.25rem 5rem;
		text-align: center;
		color: hsl(var(--foreground));
	}
	.hl-missing__case {
		width: 11rem;
		height: auto;
		margin-bottom: 1rem;
		fill: none;
		stroke: hsl(var(--primary));
		stroke-width: 1.25;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.hl-draw {
		stroke-dasharray: 220;
		stroke-dashoffset: 220;
		animation: hl-draw 900ms cubic-bezier(0.2, 0.7, 0.2, 1) forwards;
	}
	.hl-draw--late {
		animation-delay: 450ms;
	}
	@keyframes hl-draw {
		to {
			stroke-dashoffset: 0;
		}
	}
	.hl-missing__code {
		display: flex;
		width: min(18rem, 80vw);
		align-items: center;
		gap: 1rem;
		margin: 0;
		color: hsl(var(--primary));
		font-family: var(--font-heading, serif);
		font-size: 0.8125rem;
		letter-spacing: 0.4em;
	}
	.hl-missing__code::before,
	.hl-missing__code::after {
		content: '';
		height: 1px;
		flex: 1;
		background: currentColor;
		opacity: 0.6;
	}
	.hl-missing__title {
		max-width: 30ch;
		margin: 1.25rem 0 0.5rem;
		font-family: var(--font-heading, serif);
		font-size: clamp(1.75rem, 4.5vw, 2.75rem);
		font-weight: 500;
		line-height: 1.15;
	}
	.hl-missing__lede {
		max-width: 40ch;
		margin: 0 0 1.75rem;
		opacity: 0.78;
	}
	.hl-missing__search {
		display: flex;
		width: min(28rem, 100%);
		border: 1px solid hsl(var(--primary) / 0.55);
		transition: border-color 200ms ease-out;
	}
	.hl-missing__search:focus-within {
		border-color: hsl(var(--primary));
	}
	.hl-missing__search input {
		min-width: 0;
		min-height: 2.875rem;
		flex: 1;
		border: 0;
		background: transparent;
		padding: 0 1rem;
		color: inherit;
		font-size: 1rem;
		outline: none;
	}
	.hl-missing__search input::placeholder {
		color: inherit;
		opacity: 0.6;
	}
	.hl-missing__search button {
		min-height: 2.875rem;
		padding: 0 1.25rem;
		border: 0;
		background: hsl(var(--primary));
		color: hsl(var(--primary-foreground));
		font-size: 0.75rem;
		font-weight: 600;
		letter-spacing: 0.2em;
		text-transform: uppercase;
		cursor: pointer;
		transition:
			opacity 180ms ease-out,
			transform 180ms ease-out;
	}
	.hl-missing__search button:hover {
		opacity: 0.88;
	}
	.hl-missing__search button:active {
		transform: scale(0.97);
	}
	.hl-missing__search button:focus-visible,
	.hl-missing__links a:focus-visible {
		outline: 2px solid hsl(var(--primary));
		outline-offset: 3px;
	}
	.hl-missing__links {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.75rem;
		margin-top: 1.5rem;
		font-size: 0.75rem;
		letter-spacing: 0.18em;
		text-transform: uppercase;
	}
	.hl-missing__links a {
		position: relative;
		padding: 0.5rem 0;
		color: inherit;
		text-decoration: none;
	}
	.hl-missing__links a::after {
		content: '';
		position: absolute;
		left: 0;
		right: 0;
		bottom: 0.25rem;
		height: 1px;
		background: hsl(var(--primary));
		transform: scaleX(0);
		transform-origin: center;
		transition: transform 220ms ease-out;
	}
	.hl-missing__links a:hover::after,
	.hl-missing__links a:focus-visible::after {
		transform: scaleX(1);
	}
	@media (prefers-reduced-motion: reduce) {
		.hl-draw {
			animation: none;
			stroke-dashoffset: 0;
		}
		.hl-missing__search button:active {
			transform: none;
		}
		.hl-missing__links a::after {
			transition: opacity 200ms ease-out;
			transform: scaleX(1);
			opacity: 0;
		}
		.hl-missing__links a:hover::after,
		.hl-missing__links a:focus-visible::after {
			opacity: 1;
		}
	}
</style>
