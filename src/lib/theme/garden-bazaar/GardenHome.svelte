<script lang="ts">
 import {onMount} from 'svelte'
 import GamlaCard from './GamlaCard.svelte'
 import {type ComposerSection} from '$lib/composer/helpers.js'
 import {gardenHome,type GardenCategoryInput,type GardenIcon} from './garden-home.js'
 import './garden.css'
 // The design is the owner's and stays as it is (18 Dec 2026); every word, picture and link comes
 // from the store's own sections and categories (garden-home.ts says which feeds which part).
 let {sections,categories=[],preview=false,currency='INR'}:{sections:ComposerSection[];categories?:GardenCategoryInput[];preview?:boolean;currency?:string}=$props()
 const view=$derived(gardenHome(sections,categories))
 const slides=$derived(view.slides)
 const shown=$derived(view.categories.slice(0,8))
 const more=$derived(view.categories.slice(8))
 const marks=['↔','▣','▱','?']
 const boxIcons:GardenIcon[]=['box','tray','help']
 let current=$state(0)
 let paused=$state(false)
 let hovering=$state(false)
 let host:HTMLDivElement
 let film=$state<HTMLVideoElement>()
 let auto=$state(true)
 let clip=$state(0)
 const video=$derived(view.videos[clip]??view.videos[0])
 function chooseClip(i:number){
  clip=i
  queueMicrotask(()=>film?.play().catch(()=>{}))
 }
 function nextClip(){
  if(auto && view.videos.length>1)chooseClip((clip+1)%view.videos.length)
 }
 function railButton(button:HTMLButtonElement){
  const rail=host.querySelector<HTMLElement>('#'+button.getAttribute('aria-controls'))
  if(!rail)return
  if(button.dataset.step){
   const step=(rail.children[1] as HTMLElement)?.offsetLeft-(rail.children[0] as HTMLElement)?.offsetLeft
   const offset=rail.scrollLeft+Number(button.dataset.step)*(step||rail.clientWidth)
   rail.scrollTo({left:offset<0?rail.scrollWidth:rail.scrollLeft>=rail.scrollWidth-rail.clientWidth-1 && Number(button.dataset.step)>0?0:offset,behavior:'smooth'})
  }else{
   const stop=rail.dataset.paused!=='true'
   rail.dataset.paused=String(stop)
   button.textContent=stop?'Play':'Pause'
   button.setAttribute('aria-label',stop?'Play automatic sliding':'Pause automatic sliding')
  }
 }
 onMount(()=>{
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  paused=reduced
  auto=!reduced
  const hero=host.querySelector<HTMLElement>('.hero')
  const timer=setInterval(()=>{
   if(hero&&slides.length>1&&!paused&&!hovering&&!document.hidden&&!hero.matches(':focus-within'))current=(current+1)%slides.length
  },5000)
  const rails=host.querySelectorAll<HTMLElement>('.rail')
  const advance=setInterval(()=>{
   if(document.hidden||reduced)return
   for(const rail of rails){
    const box=rail.getBoundingClientRect()
    if(box.top>innerHeight||box.bottom<0||rail.dataset.paused==='true'||rail.matches(':hover,:focus-within'))continue
    if(rail.scrollLeft>=rail.scrollWidth-rail.clientWidth-1)rail.scrollLeft=0
    else rail.scrollLeft+=1
   }
  },44)
  const observer=new IntersectionObserver(([entry])=>{
   if(!film)return
   if(!entry.isIntersecting)film.pause()
   else if(auto)film.play().catch(()=>{})
  },{threshold:.45})
  if(film)observer.observe(film)
  return ()=>{clearInterval(timer);clearInterval(advance);observer.disconnect()}
 })
</script>
{#snippet icon(name:GardenIcon)}<svg aria-hidden="true" fill="none" height="22" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.65" viewBox="0 0 24 24" width="22">{#if name==='hanging'}<path d="m5 12 7-9 7 9M4 12h16l-3 7H7z"></path>{:else if name==='leaf'}<path d="M20 4c-9 0-14 4-14 10 0 4 4 5 7 3 5-2 7-7 7-13ZM4 20l10-10"></path>{:else if name==='house'}<path d="m3 11 9-7 9 7M6 10v10h12V10"></path>{:else if name==='sun'}<circle cx="12" cy="12" r="4"></circle><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2"></path>{:else if name==='tray'}<path d="M3 10h18l-3 6H6zM6 19h12"></path>{:else if name==='sprout'}<path d="M12 20v-8M12 14c-5 0-7-2-7-6 4 0 7 2 7 6Zm0-3c0-5 3-7 7-7 0 4-2 7-7 7Z"></path>{:else if name==='box'}<path d="m12 3 8 4v10l-8 4-8-4V7zM4 7l8 4 8-4m-8 4v10"></path>{:else if name==='help'}<circle cx="12" cy="12" r="9"></circle><path d="M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2m0 3h.01"></path>{:else}<path d="M4 10h16l-2 10H6L4 10ZM3 7h18v3H3z"></path>{/if}</svg>{/snippet}
{#snippet chevron()}<svg aria-hidden="true" fill="none" height="22" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.65" viewBox="0 0 24 24" width="22"><path d="m9 5 7 7-7 7"></path></svg>{/snippet}
{#snippet grid()}<svg aria-hidden="true" fill="none" height="22" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.65" viewBox="0 0 24 24" width="22"><rect height="6" rx="1" width="6" x="4" y="4"></rect><rect height="6" rx="1" width="6" x="14" y="4"></rect><rect height="6" rx="1" width="6" x="4" y="14"></rect><rect height="6" rx="1" width="6" x="14" y="14"></rect></svg>{/snippet}
{#snippet railActions(id:string,label:string)}<div class="railActions">
<button aria-controls={id} aria-label="Previous {label}" data-rail={id} data-step="-1" onclick={(e)=>railButton(e.currentTarget)} type="button">‹</button>
<button aria-controls={id} aria-label="Next {label}" data-rail={id} data-step="1" onclick={(e)=>railButton(e.currentTarget)} type="button">›</button><button aria-controls={id} aria-label="Pause automatic sliding" class="railToggle" onclick={(e)=>railButton(e.currentTarget)} type="button">Pause</button></div>{/snippet}
{#snippet promo(t:{title:string;href:string;image:string;cta:string})}<a class="collectionPromo" href={t.href}><img alt="" decoding="async" loading="lazy" src={t.image}/><div><h3>{t.title}</h3><span>{t.cta||'Shop now'} →</span></div></a>{/snippet}
<div class="gb-shop" bind:this={host}>{#if !slides.length}<h1 class="sr-only">{view.featured?.title||'Home'}</h1>{/if}{#if shown.length||slides.length||view.shortcuts.length}<div class="layout">
{#if shown.length}<aside aria-labelledby="category-heading" class="categories" id="categories">
<h2 id="category-heading">{@render grid()} Shop by Category</h2>
<ul>{#each shown as c (c.href)}<li><a href={c.href}>{@render icon(c.icon)}<span>{c.name}</span>{@render chevron()}</a></li>
{/each}</ul>
{#if more.length}<details class="moreCats"><summary>{@render grid()} View all categories {@render chevron()}</summary><ul>{#each more as c (c.href)}<li><a href={c.href}>{@render icon(c.icon)}<span>{c.name}</span>{@render chevron()}</a></li>
{/each}</ul><a class="allLink" href="/products">Browse all products</a></details>{/if}
</aside>{/if}
{#if slides.length}<section aria-label="Featured" aria-roledescription="carousel" class="hero" onpointerenter={()=>hovering=true} onpointerleave={()=>hovering=false}>
{#each slides as s,i}<article aria-label="{i+1} of {slides.length}" aria-roledescription="slide" class="slide" hidden={current!==i} id="slide-{i+1}"><picture><source media="(max-width: 620px)" srcset={s.mobileImage}/><img alt="" fetchpriority={i===0?'high':undefined} height="600" loading={i===0?undefined:'lazy'} src={s.image} width="1800"/></picture>{#if s.heading||s.text||(s.href&&s.buttonText)}<div class="slideCopy">{#if s.heading}{#if i===0}<h1>{s.heading}</h1>{:else}<h2>{s.heading}</h2>{/if}{/if}{#if s.text}<p>{s.text}</p>{/if}{#if s.href&&s.buttonText}<a class="shopNow" href={s.href}>{s.buttonText} {@render chevron()}</a>{/if}</div>{/if}</article>
{/each}
{#if slides.length>1}<button aria-label="Previous slide" class="arrow prev" onclick={()=>current=(current+slides.length-1)%slides.length} type="button"><svg aria-hidden="true" fill="none" height="22" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.65" viewBox="0 0 24 24" width="22"><path d="m15 5-7 7 7 7"></path></svg></button><button aria-label="Next slide" class="arrow next" onclick={()=>current=(current+1)%slides.length} type="button">{@render chevron()}</button>
<div aria-label="Carousel controls" class="dots">{#each slides as s,i}<button aria-controls="slide-{i+1}" aria-current={current===i?'true':undefined} aria-label={s.heading?`Show slide ${i+1}: ${s.heading}`:`Show slide ${i+1}`} data-slide={i} onclick={()=>current=i} type="button"></button>{/each}<button aria-label={paused?'Play carousel':'Pause carousel'} class="pause" onclick={()=>paused=!paused} type="button"><svg aria-hidden="true" fill="none" height="22" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.65" viewBox="0 0 24 24" width="22"><path d={paused?'m8 5 12 7-12 7z':'M9 5v14m6-14v14'}></path></svg></button></div>{/if}
</section>{/if}
{#if view.shortcuts.length}<aside aria-label="Shopping shortcuts" class="right">{#each view.shortcuts as t,i}<a href={t.href||'/products'}><span class="cardIcon">{@render icon(t.icon==='pot'?boxIcons[i]:t.icon)}</span><span><strong>{t.title}</strong>{#if t.text}<small>{t.text}</small>{/if}</span>{@render chevron()}</a>
{/each}</aside>{/if}
{#if view.ranges.length}<nav aria-label="Explore our ranges" class="benefits">{#each view.ranges as c (c.href)}<a href={c.href}><span class="cardIcon">{@render icon(c.icon)}</span><span><strong>{c.name}</strong>{#if c.description}<small>{c.description}</small>{/if}</span>{@render chevron()}</a>
{/each}<a href="/products?sort=updatedAt%3Adesc"><span class="cardIcon">{@render icon('sprout')}</span><span><strong>New arrivals</strong><small>See what’s new in store</small></span>{@render chevron()}</a></nav>{/if}
</div>{/if}{#if view.guides.length}<div class="greenBand"><nav aria-label="Shopping guides">{#each view.guides as g,i}<span class="guide"><span aria-hidden="true" class="mark">{marks[i]}</span><span><strong>{g.title}</strong>{#if g.text}<small>{g.text}</small>{/if}</span></span>{/each}</nav></div>{/if}<div class="shopSections">
{#if video}<section aria-labelledby="garden-heading" class="homeBand film">
{#if view.videos[0].title||view.videos[0].caption}<div class="bandTitle"><div>{#if view.videos[0].title}<h2 id="garden-heading">{view.videos[0].title}</h2>{/if}{#if view.videos[0].caption}<p>{view.videos[0].caption}</p>{/if}</div></div>{/if}
<!-- svelte-ignore a11y_media_has_caption -->
<video bind:this={film} onended={nextClip} aria-label={video.title||'Video'} controls="" id="gardenVideo" muted="" playsinline="" poster={video.poster||undefined} preload="none" src={video.src}></video>
{#if view.videos.length>1}<div aria-label="Choose a video" class="filmTabs" role="group">{#each view.videos as v,i}<button aria-controls="gardenVideo" aria-pressed={clip===i} onclick={()=>chooseClip(i)} type="button">{v.title||`Video ${i+1}`}</button>{/each}</div>{/if}
<div class="filmCredit"><button aria-controls="gardenVideo" id="filmToggle" onclick={()=>{auto=!auto;if(auto)film?.play().catch(()=>{});else film?.pause()}} type="button">{auto?'Pause autoplay':'Play automatically'}</button>{#if video.credit}<a href={video.credit.href} id="filmCredit">Watch on {video.credit.label} ↗</a>{/if}</div>
</section>{/if}
{#if view.categoryRail}<section aria-label={view.categoryRail.title} class="homeBand" id="shop-categories">
<div class="bandTitle"><h2>{view.categoryRail.title}</h2><div class="categoryActions">{#if shown.length}<a class="viewLink" href="#categories">All categories →</a>{/if}{@render railActions('category-rail','categories')}</div></div>
<div class="rail continuousRail" id="category-rail">{#each view.categoryRail.items as t}<a class="categoryTile" href={t.href}><img alt="" decoding="async" loading="lazy" src={t.image}/><span>{t.title}</span></a>{/each}</div>
</section>{/if}
{#if view.collections}<section aria-label={view.collections.title||'Collections'} class="homeBand">
<div class="bandTitle"><div>{#if view.collections.title}<h2>{view.collections.title}</h2>{/if}{#if view.collections.subtitle}<p>{view.collections.subtitle}</p>{/if}</div>{@render railActions('collections',view.collections.title||'collections')}</div>
<div class="rail collectionsRail continuousRail" id="collections">{#each view.collections.items as t}{@render promo(t)}{/each}</div>
</section>{/if}
{#if view.budget}<section aria-label={view.budget.title||'Offers'} class="homeBand" id="budget">
<div class="bandTitle"><div>{#if view.budget.title}<h2>{view.budget.title}</h2>{/if}{#if view.budget.subtitle}<p>{view.budget.subtitle}</p>{/if}</div>{@render railActions('budget-rail',view.budget.title||'offers')}</div>
<div class="rail budgetRail continuousRail" id="budget-rail">{#each view.budget.items as t,i}<a class={i%2?'budgetTile altBudgetTile':'budgetTile'} href={t.href}><div><strong>{t.title}</strong><span>{t.cta||'Shop now'} →</span></div><img alt="" decoding="async" loading="lazy" src={t.image}/></a>{/each}</div>
</section>{/if}
{#if view.featured}<section aria-label={view.featured.title||'Featured products'} class="homeBand">
<div class="bandTitle"><div><h2>{view.featured.title||'Featured products'}</h2></div>{@render railActions('featured',view.featured.title||'Featured products')}</div>
<div class="rail continuousRail" id="featured">{#each view.featured.products as product (product.id)}<GamlaCard {product} {preview} {currency}/>{/each}</div>
</section>{/if}
{#if view.spaces}<section aria-label={view.spaces.title||'Shop more'} class="homeBand">
<div class="bandTitle"><h2>{view.spaces.title}</h2>{#if shown.length}<a class="viewLink" href="#categories">All categories →</a>{/if}</div>
<div class="landscapeGrid">{#each view.spaces.items as t}{@render promo(t)}{/each}</div>
</section>{/if}
{#if view.catalogue}<section aria-label={view.catalogue.title||'Explore All Products'} class="homeBand" id="all-products">
<div class="bandTitle"><h2>{view.catalogue.title||'Explore All Products'}</h2><a class="viewLink" href={view.catalogue.link}>{view.catalogue.linkText||'View full catalogue'} →</a></div>
{#if view.categories.length}<ul class="quickCats"><li><a href="/products">All products</a></li>{#each view.categories.slice(0,4) as c (c.href)}<li><a href={c.href}>{c.name}</a></li>{/each}</ul>{/if}
<div class="catalogGrid">{#each view.catalogue.products as product}<GamlaCard {product} {preview} {currency}/>{/each}</div>
</section>{/if}
</div></div>
