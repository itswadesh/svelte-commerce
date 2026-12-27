<script lang="ts">
	import { page } from '$app/state'
	import { isCmsPageResolvable, policyLabel } from './cms-pages.js'

	/**
	 * The short notice shown where a form collects personal details: what the details are used for,
	 * and a link to the store's privacy page.
	 *
	 * The sentence about use always shows, because the shopper is owed it whether or not the store
	 * has written a policy. The link only shows when the page is published (the same test the footer
	 * uses), so a store without one never sends a shopper to a 404 or names a document it cannot
	 * show. It appears, as a working link, the moment the merchant publishes the page.
	 */
	interface Props {
		/** What the form does with the details, in one or two plain sentences. */
		text: string
		/** Words before the link: "See our" reads "See our Privacy policy."; '' leaves the link alone. */
		linkLead?: string
		class?: string
		/** Lets the sign-in modal close itself when the link is followed. */
		onnavigate?: () => void
	}

	const { text, linkLead = 'See our', class: className = '', onnavigate }: Props = $props()

	const showLink = $derived(isCmsPageResolvable('/privacy-policy', page?.data?.cmsPages ?? []))
	// The merchant's own title for the page when it has one, so the link names what it opens.
	const label = $derived(policyLabel('/privacy-policy', page?.data?.cmsTitles, 'Privacy policy'))
</script>

<p class="text-xs leading-relaxed text-muted-foreground {className}">
	{text}{#if showLink}{' '}{#if linkLead}{linkLead}{' '}{/if}<a
			href="/privacy-policy"
			class="rounded-sm font-medium text-foreground underline underline-offset-2 transition-colors duration-150 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 motion-reduce:transition-none"
			onclick={() => onnavigate?.()}>{label}</a
		>.{/if}
</p>
