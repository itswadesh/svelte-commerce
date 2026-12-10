// Run after `npm run build`: the server build must load jsdom from node_modules, not bundle it.
//
// kitcommerce-core's sanitize() (the footer's HTML) loads jsdom on the server. Bundled into the ESM
// server build, jsdom threw "require is not defined in ES module scope", so every server-side
// sanitize() logged an error and returned '' (about 50 errors an hour in the live log, 10 Dec 2026).
// This fails if jsdom is bundled again, and checks that the external jsdom the build imports at
// run time loads from where the server chunks sit and builds a document.
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'

const dir = 'build/server/chunks'
const fail = (why) => {
	console.error(`check-server-sanitize: ${why}`)
	process.exit(1)
}

const files = readdirSync(dir).filter((f) => f.endsWith('.js'))
const bundled = files.filter((f) => readFileSync(join(dir, f), 'utf8').includes('requireXMLHttpRequestImpl'))
if (bundled.length) fail(`jsdom is bundled into the server build (${bundled.join(', ')}); keep it in vite.config's ssr.external`)
if (!files.some((f) => /\bimport\(\s*["']jsdom["']\s*\)|from\s*["']jsdom["']/.test(readFileSync(join(dir, f), 'utf8')))) {
	fail('no server chunk imports jsdom: has sanitize() stopped loading it?')
}

// Resolve jsdom the way an import in build/server/chunks does at run time.
const fromChunks = createRequire(pathToFileURL(resolve(dir, 'index.js')).href)
let JSDOM
try {
	;({ JSDOM } = await import(pathToFileURL(fromChunks.resolve('jsdom')).href))
} catch (e) {
	fail(`jsdom does not load from ${dir}: ${e.message}`)
}
const doc = new JSDOM('').window.document.implementation.createHTMLDocument('sanitize')
const div = doc.createElement('div')
div.innerHTML = '<p>Hand-made <b>soap</b></p>'
if (div.querySelector('b')?.textContent !== 'soap') fail('jsdom loaded but did not parse HTML')
console.log('check-server-sanitize: ok, jsdom is external and loads from the server build')
