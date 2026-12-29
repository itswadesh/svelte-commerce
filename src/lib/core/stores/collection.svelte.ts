import { getContext, onMount, setContext } from 'svelte'
import { collectionService } from '$lib/core/services/index.js'
import type { Collection, Product } from '$lib/core/types'

/**
 * A collection as the engine returns it. The connector's Collection type lists only the stored
 * columns; the list endpoint also sends the display fields and the nested products.
 */
export type CollectionRow = Collection & {
  rank?: string
  subTitle?: string
  img?: string
  collectionvalues?: { id: string; products?: Product }[]
}

class CollectionState {
  static instance: CollectionState | null = null

  loading = $state(false)
  count = $state(0)
  collections: CollectionRow[] | null = $state(null)

  setState = async () => {
    try {
      this.loading = true
      this.count = 0
      const res = await collectionService.list({})
      this.count = res?.data?.length
      this.collections = res?.data
    } catch (e: any) {
      console.error('While fetching collection', e)
    } finally {
      this.loading = false
    }
  }

  getOneById = (id: string) => {
    return this.collections?.find(x => x.id === id)
  }

  // `rank` is a varchar column on product_collections, not a number.
  getOneByRank = (rank: string) => {
    return this.collections?.find(x => x.rank === rank)
  }
}

const COLLECTION_KEY = Symbol('COLLECTION')

export function setCollectionState() {
  return setContext(COLLECTION_KEY, new CollectionState())
}

// The list is fetched by the first block that reads it, not by the page that provides it: the home
// page provides it on every store, and most home pages have no collection block, so fetching it up
// front was a request nothing used.
export function getCollectionState() {
  const state = getContext<ReturnType<typeof setCollectionState>>(COLLECTION_KEY)
  onMount(() => {
    if (state && !state.collections && !state.loading) state.setState()
  })
  return state
}

