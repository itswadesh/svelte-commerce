import { describe, it, expect, vi } from 'vitest'
import { whenIdle } from '../src/lib/utils/when-idle'

describe('whenIdle', () => {
	it('runs once the browser is idle, with the timeout as its limit, and the cleanup cancels it', () => {
		const ric = vi.fn(() => 7)
		const cic = vi.fn()
		Object.assign(window, { requestIdleCallback: ric, cancelIdleCallback: cic })
		const fn = vi.fn()
		const stop = whenIdle(fn)
		expect(ric).toHaveBeenCalledWith(fn, { timeout: 2500 })
		stop()
		expect(cic).toHaveBeenCalledWith(7)
	})

	it('falls back to a timer where there is no requestIdleCallback', () => {
		vi.useFakeTimers()
		Object.assign(window, { requestIdleCallback: undefined })
		const fn = vi.fn()
		whenIdle(fn)
		vi.advanceTimersByTime(1499)
		expect(fn).not.toHaveBeenCalled()
		vi.advanceTimersByTime(1)
		expect(fn).toHaveBeenCalledOnce()
		const later = vi.fn()
		whenIdle(later)()
		vi.advanceTimersByTime(5000)
		expect(later).not.toHaveBeenCalled()
		vi.useRealTimers()
	})
})
