import { BlogService } from '$lib/core/services/index.js'
import { error } from '@sveltejs/kit'

// Server-render the blog list so crawlers see real content instead of a
// client-side loading skeleton. The blog is a plugin a store switches on
// (D586): while it is off the engine answers 404, and so does /blog.
export const load = async ({ fetch, url }: any) => {
	const blogService = new BlogService(fetch)
	const page = Number(url.searchParams.get('page')) || 1
	const q = url.searchParams.get('q') || ''
	try {
		const blogs = await blogService.list({ page, q })
		return { blogs }
	} catch (e: any) {
		if (e?.status === 404) throw error(404, 'This store has no blog')
		console.error('Error loading /blog:', e)
		return { blogs: { data: [] } }
	}
}
