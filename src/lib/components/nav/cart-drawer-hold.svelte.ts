/**
 * Something on screen that would hide the bag drawer, or be hidden by it, holds it shut while it is
 * up: the reel viewer (GoCommerce D503) adds to the bag over the whole screen, and a drawer opening
 * behind it took the focus there. Each holder adds one while it is open and takes it back on close.
 */
export const cartDrawerHold = $state({ count: 0 })
