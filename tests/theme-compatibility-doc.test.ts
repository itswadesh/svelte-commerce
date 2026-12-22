import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { THEMES } from '../src/lib/theme/registry'

// docs/theme-compatibility.md keeps one table row per theme. This fails when a theme is added to
// src/themes without a row, or a row names a theme that does not exist, so the doc cannot drift.
const doc = fs.readFileSync(path.resolve(__dirname, '../docs/theme-compatibility.md'), 'utf8')
const matrix = doc.split(/^## Matrix$/m)[1]?.split(/^## /m)[0] ?? ''
const rows = [...matrix.matchAll(/^\|\s*`([a-z0-9-]+)`\s*\|/gm)].map((m) => m[1])

// Themes that are not in the registry yet (the default base, and the two store themes of phase 2).
const CORE = ['default', 'aurum', 'garden-bazaar']

describe('theme compatibility matrix', () => {
	it('has a row for every registered theme and for the core ones', () => {
		for (const id of [...THEMES.map((t) => t.id), ...CORE]) expect(rows, `no row for ${id}`).toContain(id)
	})

	it('has no row for a theme that does not exist', () => {
		const known = new Set([...THEMES.map((t) => t.id), ...CORE])
		for (const id of rows) expect(known.has(id), `row for unknown theme ${id}`).toBe(true)
		expect(new Set(rows).size).toBe(rows.length)
	})

	it('carries a contract version', () => {
		expect(doc).toMatch(/\*\*Contract version: \d+\*\*/)
	})
})
