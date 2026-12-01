import { describe, it, expect } from 'vitest'
import { render } from '@testing-library/svelte'
import StatusCell from '$lib/components/common/status-cell.svelte'

describe('StatusCell', () => {
	it('should render nothing when no value is provided', () => {
		const { container } = render(StatusCell, { props: {} })
		// Svelte 5 leaves an anchor comment, so the test is that nothing is drawn.
		expect(container.querySelector('span')).toBeNull()
	})

	it('should render with positive status styling for "active"', () => {
		const { getByText } = render(StatusCell, { props: { value: 'active' } })
		const element = getByText('active')

		expect(element).toHaveClass('bg-success/10', 'text-success')
	})

	it('should render with warning status styling for "processing"', () => {
		const { getByText } = render(StatusCell, { props: { value: 'processing' } })
		const element = getByText('processing')

		expect(element).toHaveClass('bg-warning/10', 'text-warning')
	})

	it('should render with error status styling for "failed"', () => {
		const { getByText } = render(StatusCell, { props: { value: 'failed' } })
		const element = getByText('failed')

		expect(element).toHaveClass('bg-destructive/10', 'text-destructive')
	})

	it('should render with pending status styling for "pending"', () => {
		const { getByText } = render(StatusCell, { props: { value: 'pending' } })
		const element = getByText('pending')

		expect(element).toHaveClass('bg-muted', 'text-foreground')
	})

	it('should render with refunded status and Undo icon', () => {
		const { getByText, container } = render(StatusCell, { props: { value: 'refunded' } })
		const element = getByText('refunded')

		expect(element).toHaveClass('bg-warning/10', 'text-warning')
		// Check for Undo icon
		const undoIcon = container.querySelector('svg')
		expect(undoIcon).toBeInTheDocument()
	})

	it('should render with fulfilling status and Package2 icon', () => {
		const { getByText, container } = render(StatusCell, { props: { value: 'fulfilling' } })
		const element = getByText('fulfilling')

		expect(element).toHaveClass('bg-primary/10', 'text-primary')
		// Check for Package2 icon
		const packageIcon = container.querySelector('svg')
		expect(packageIcon).toBeInTheDocument()
	})

	it('should handle case insensitive status values', () => {
		const { getByText } = render(StatusCell, { props: { value: 'ACTIVE' } })
		const element = getByText('ACTIVE')

		expect(element).toHaveClass('bg-success/10', 'text-success')
	})

	it('should render with default styling for unknown status', () => {
		const { getByText } = render(StatusCell, { props: { value: 'unknown' } })
		const element = getByText('unknown')

		expect(element).toHaveClass('bg-muted', 'text-foreground')
	})
})
