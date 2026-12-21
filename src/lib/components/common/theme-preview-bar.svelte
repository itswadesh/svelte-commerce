<script lang="ts">
	/**
	 * The strip that says a theme preview is on (theme-preview.ts): only this browser sees the theme,
	 * and Exit ends it at once. In the page's flow and drawn by the server, so it moves nothing as the
	 * page loads; it only fades in.
	 */
	import { page } from '$app/state'

	const exitHref = $derived.by(() => {
		const url = new URL(page.url)
		url.searchParams.set('theme_preview', 'off')
		return url.pathname + url.search
	})
</script>

<div class="tpb" role="status">
	<p class="tpb-text"><strong>Theme preview.</strong> Only you can see this, and it ends on its own.</p>
	<!-- A full load: the server ends the preview, which the root layout read once for the visit. -->
	<a class="tpb-exit" href={exitHref} rel="nofollow" data-sveltekit-reload>Exit preview</a>
</div>

<style>
	.tpb {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 4px 12px;
		padding: 8px 16px;
		background: #111827;
		color: #f9fafb;
		font-size: 0.875rem;
		line-height: 1.4;
		text-align: center;
		animation: tpb-in 200ms ease-out both;
	}
	.tpb-text {
		margin: 0;
	}
	.tpb-exit {
		display: inline-flex;
		align-items: center;
		min-height: 32px;
		padding: 0 12px;
		border: 1px solid rgba(249, 250, 251, 0.6);
		border-radius: 999px;
		color: inherit;
		font-weight: 600;
		text-decoration: none;
		transition:
			background-color 150ms ease-out,
			transform 150ms ease-out;
	}
	.tpb-exit:hover {
		background: rgba(249, 250, 251, 0.14);
	}
	.tpb-exit:active {
		transform: scale(0.96);
	}
	.tpb-exit:focus-visible {
		outline: 2px solid #f9fafb;
		outline-offset: 2px;
	}
	@keyframes tpb-in {
		from {
			opacity: 0;
		}
		to {
			opacity: 1;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.tpb {
			animation: none;
		}
		.tpb-exit {
			transition: background-color 150ms ease-out;
		}
		.tpb-exit:active {
			transform: none;
		}
	}
</style>
