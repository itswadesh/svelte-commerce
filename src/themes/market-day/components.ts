import type { ThemeComponents } from '$lib/theme/contract.js'
import NotFound from '$lib/theme/ThemeNotFound.svelte'

// The shared missing page; this theme's look for it is the tnf__* block in styles.css.
export default { NotFound } satisfies ThemeComponents
