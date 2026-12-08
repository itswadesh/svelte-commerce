import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/svelte'

vi.mock('$lib/core/services/index.js', () => ({ orderService: { downloadLink: vi.fn() } }))
vi.mock('$lib/motion', () => ({ fade: () => ({ duration: 0 }), slide: () => ({ duration: 0 }) }))

const { default: OrderDownloads } = await import('$lib/components/order/order-downloads.svelte')

type Status = 'ready' | 'expired' | 'used_up' | 'revoked'
const file = (over: { downloads?: number; used?: number; limit?: number | null; status?: Status } = {}) => ({
	id: '9',
	title: 'Guide',
	filename: 'guide.pdf',
	size: 300000,
	downloads: 1,
	used: 1,
	limit: 3,
	expiresAt: null,
	status: 'ready' as Status,
	...over
})

describe('download counts (D453)', () => {
	it('say how many of the allowed downloads are used', () => {
		render(OrderDownloads, { downloads: [file()], orderNo: 'GC-1' })
		expect(screen.getByTestId('download-count')).toHaveTextContent('1 of 3 downloads used')
		expect(screen.getByRole('button', { name: 'Download guide.pdf' })).toBeEnabled()
	})

	it('say the limit is reached, with no button, once every download is used', () => {
		render(OrderDownloads, { downloads: [file({ downloads: 3, used: 3, status: 'used_up' })], orderNo: 'GC-1' })
		expect(screen.getByTestId('download-count')).toHaveTextContent('3 of 3 downloads used')
		expect(screen.getByRole('alert')).toHaveTextContent("You've used all 3 downloads of this file. Contact the store for more.")
		expect(screen.queryByRole('button')).toBeNull()
	})

	it('show no count for a file without a limit', () => {
		render(OrderDownloads, { downloads: [file({ limit: null })], orderNo: 'GC-1' })
		expect(screen.queryByTestId('download-count')).toBeNull()
	})
})
