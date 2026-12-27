<script lang="ts">
	import { page } from '$app/state'
	import { sameOriginFontsHref } from '$lib/fonts'

	/**
	 * Applies the store's admin-set body font (store.themeFontFamily, edited on the admin
	 * Theme page) over the active theme's default. 'system' or unset = keep the theme's own
	 * typography. A chosen font sets the headings too: the default theme's own headings are a
	 * serif (2026-12-12), and a store that picked its font keeps that font throughout rather than
	 * gaining a serif it never chose. The theme editor's heading_font, applied later with
	 * !important (theme-tokens.ts), still wins over this.
	 * Set on both :root and the [data-theme] shell so it beats the per-theme font blocks.
	 */
	const STACKS: Record<string, string> = {
		inter: "'Inter', ui-sans-serif, system-ui, sans-serif",
		roboto: "'Roboto', ui-sans-serif, system-ui, sans-serif",
		poppins: "'Poppins', ui-sans-serif, system-ui, sans-serif"
	}
	// Inter is self-hosted (src/app.css), so it needs no stylesheet.
	const GOOGLE: Record<string, string> = {
		roboto: 'Roboto:wght@400;500;700',
		poppins: 'Poppins:wght@400;500;600;700'
	}

	const raw = $derived(String(page.data?.store?.themeFontFamily || '').trim())
	const stack = $derived.by(() => {
		if (!raw || raw.toLowerCase() === 'system') return ''
		const key = raw.toLowerCase()
		if (STACKS[key]) return STACKS[key]
		// Full stacks like "Georgia, serif" are stored verbatim — use as-is.
		return raw
	})
	const googleHref = $derived(
		GOOGLE[raw.toLowerCase()]
			? sameOriginFontsHref(`https://fonts.googleapis.com/css2?family=${GOOGLE[raw.toLowerCase()]}&display=swap`)
			: ''
	)

	$effect(() => {
		const targets = [document.documentElement, document.querySelector('[data-theme]')].filter(
			Boolean
		) as HTMLElement[]
		for (const el of targets) {
			if (stack) {
				el.style.setProperty('--font-body', stack)
				el.style.setProperty('--font-primary', stack)
				el.style.setProperty('--font-heading', stack)
			} else {
				el.style.removeProperty('--font-body')
				el.style.removeProperty('--font-primary')
				el.style.removeProperty('--font-heading')
			}
		}
	})
</script>

<svelte:head>
	{#if googleHref}
		<link rel="stylesheet" href={googleHref} />
	{/if}
</svelte:head>
