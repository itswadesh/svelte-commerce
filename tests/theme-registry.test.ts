import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import postcss from 'postcss'
import { THEMES, hasThemeStyles, loadThemeComponents, themeManifest } from '../src/lib/theme/registry'
import { THEME_SLOTS } from '../src/lib/theme/contract'

// The theme contract (docs/theme-architecture.md): each src/themes/<id> is self-contained, so the
// registry can load it for its own stores only and adding one edits no core file.
const root = path.resolve(__dirname, '..')
const themesDir = path.join(root, 'src/themes')
const folders = fs.readdirSync(themesDir).filter((f) => fs.statSync(path.join(themesDir, f)).isDirectory())
const schema = JSON.parse(fs.readFileSync(path.join(themesDir, 'theme.schema.json'), 'utf8'))

describe('theme packages', () => {
	it('registers every folder by its theme.json, under its own id', () => {
		expect(THEMES.map((t) => t.id).sort()).toEqual([...folders].sort())
		for (const id of folders) expect(themeManifest(id)?.id).toBe(id)
		expect(themeManifest('no-such-theme')).toBeNull()
		expect(themeManifest(null)).toBeNull()
	})

	it('keeps each manifest to the schema the engine and admin read', () => {
		const allowed = Object.keys(schema.properties)
		for (const t of THEMES) {
			for (const key of schema.required) expect(t, `${t.id}.${key}`).toHaveProperty(key)
			for (const key of Object.keys(t)) expect(allowed, `${t.id} has unknown field ${key}`).toContain(key)
			expect(t.id).toMatch(new RegExp(schema.properties.id.pattern))
			expect(t.kind).toBe('layout')
		}
	})

	it('names a full theme only by the engine, and every other one by a signature no other theme shares', () => {
		const seen = new Set<string>()
		for (const t of THEMES) {
			if (t.full) {
				expect(t.signature, t.id).toBeNull()
				continue
			}
			expect(t.signature, t.id).not.toBeNull()
			const key = JSON.stringify(t.signature)
			expect(seen.has(key), `${t.id} shares a signature`).toBe(false)
			seen.add(key)
		}
	})

	it('gives every layout a styles.css scoped to its own layout, so loading only that theme loses nothing', () => {
		for (const t of THEMES) {
			expect(hasThemeStyles(t.id), t.id).toBe(true)
			const css = postcss.parse(fs.readFileSync(path.join(themesDir, t.id, 'styles.css'), 'utf8'))
			const loose: string[] = []
			css.walkRules((rule) => {
				if (rule.parent?.type === 'atrule' && /keyframes$/.test((rule.parent as postcss.AtRule).name)) return
				for (const s of rule.selectors) if (!s.includes(`[data-layout='${t.id}']`)) loose.push(s)
			})
			expect(loose, `${t.id}: rules outside [data-layout='${t.id}']`).toEqual([])
		}
	})

	it('exports exactly the parts each manifest says it replaces, with no styles of their own', async () => {
		for (const t of THEMES) {
			for (const slot of t.components) expect(THEME_SLOTS).toContain(slot)
			const parts = await loadThemeComponents(t.id)
			expect(Object.keys(parts).sort(), t.id).toEqual([...t.components].sort())
			for (const file of fs.readdirSync(path.join(themesDir, t.id)).filter((f) => f.endsWith('.svelte'))) {
				expect(fs.readFileSync(path.join(themesDir, t.id, file), 'utf8'), `${t.id}/${file}`).not.toMatch(/<style[\s>]/)
			}
		}
		expect(await loadThemeComponents(null)).toEqual({})
		expect(await loadThemeComponents('no-such-theme')).toEqual({})
	})

	it('gives every theme package its own missing page, the premium themes sharing one', async () => {
		// Before, only Heirloom had one and the other premium themes fell back to the plain core 404.
		const shared = (await import('../src/lib/theme/ThemeNotFound.svelte')).default
		for (const t of THEMES) {
			const { NotFound } = await loadThemeComponents(t.id)
			expect(NotFound, t.id).toBeTruthy()
			if (t.id === 'heirloom') continue
			expect(NotFound, t.id).toBe(shared)
			// The shared markup is plain; the look is the theme's, so each one dresses the hooks.
			expect(fs.readFileSync(path.join(themesDir, t.id, 'styles.css'), 'utf8'), t.id).toContain(`[data-layout='${t.id}'] .tnf__`)
		}
		// A theme's parts are manual chunks and Rollup pulls their imports in with them; importing the
		// store config through the taxonomy from here broke the server build, so the page imports nothing.
		expect(fs.readFileSync(path.join(root, 'src/lib/theme/ThemeNotFound.svelte'), 'utf8')).not.toMatch(/^\s*import\s/m)
	})

	it('is reached by core code only through the registry', () => {
		const offenders: string[] = []
		const walk = (dir: string) => {
			for (const f of fs.readdirSync(dir)) {
				const p = path.join(dir, f)
				if (fs.statSync(p).isDirectory()) {
					if (p !== themesDir) walk(p)
				} else if (/\.(ts|js|svelte)$/.test(f) && !p.endsWith(path.join('lib', 'theme', 'registry.ts'))) {
					if (/['"`](?:\$lib\/\.\.\/themes|\/src\/themes|(?:\.\.\/)+themes)\//.test(fs.readFileSync(p, 'utf8'))) offenders.push(path.relative(root, p))
				}
			}
		}
		walk(path.join(root, 'src'))
		expect(offenders).toEqual([])
	}, 30_000) // reads every source file
})
