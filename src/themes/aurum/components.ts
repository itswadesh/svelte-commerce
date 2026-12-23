import type { ThemeComponents } from '$lib/theme/contract.js'
import NotFound from './NotFound.svelte'
import Nav from './Nav.svelte'
import Footer from './Footer.svelte'
import Home from './Home.svelte'
import Homepage from './Homepage.svelte'
import CategoryRail from './CategoryRail.svelte'
import BagHeading from './BagHeading.svelte'
import DetailTools from './DetailTools.svelte'

// The bag keeps the store's own header rather than checkout's bare bar.
export default { NotFound, Nav, Footer, CheckoutNav: Nav, Home, Homepage, CategoryRail, BagHeading, DetailTools } satisfies ThemeComponents
