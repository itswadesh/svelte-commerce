<script lang="ts">
	// The merchant's own model, drawn with three.js. Loaded only when a shopper opens the 3D view
	// (viewer-3d.svelte imports this file on demand), so the product page never carries three.
	import { onMount } from 'svelte'
	import {
		Box3,
		LoadingManager,
		MathUtils,
		NeutralToneMapping,
		PMREMGenerator,
		PerspectiveCamera,
		Scene,
		Spherical,
		SRGBColorSpace,
		Vector3,
		WebGLRenderer
	} from 'three'
	import type { Material, Mesh, Object3D, Texture } from 'three'
	import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
	import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
	import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js'
	import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
	import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
	import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
	import { base } from '$app/paths'
	import type { Engraving, ViewAnchor } from '$lib/product/views-3d'
	import { easeInOutCubic, focusPose, poseAt, samePose, turnDuration, type Pose } from './engrave/camera'
	import { aspectOf, EngravingLayer, focusOf, type Raster } from './engrave/layer'
	import { drawMask, type TextContext } from './engrave/layout'

	let {
		url,
		anchors = [],
		engravings = [],
		focus = null,
		reducedMotion = false,
		onready,
		onerror,
		onprogress,
		oninteract
	}: {
		url: string
		anchors?: ViewAnchor[]
		engravings?: Engraving[]
		/** The anchor to turn to and read: the place the shopper is engraving. */
		focus?: string | null
		reducedMotion?: boolean
		onready?: () => void
		onerror?: (err: unknown) => void
		onprogress?: (fraction: number) => void
		oninteract?: () => void
	} = $props()

	let host: HTMLDivElement
	// The places engraved and the one the camera has turned to, for a test to wait on.
	let drawnAt = $state('')
	let focusedAt = $state('')

	// Set once the model is up; the arrow keys, the zoom buttons and Reset go through these.
	let controls: OrbitControls | null = null
	let home: { position: Vector3; target: Vector3 } | null = null
	let dirty = true
	// New words, a new font or a new place are drawn on the next frame, however fast the keys come.
	let redraw = true
	let tween: { from: Pose; to: Pose; start: number; duration: number; anchor: string } | null = null
	$effect(() => {
		void JSON.stringify(engravings)
		void focus
		redraw = true
	})

	const TURN = MathUtils.degToRad(15)
	const ZOOM = 1.25
	// The width of the viewer's button column and its margin, in CSS pixels (viewer-3d.svelte).
	const CONTROLS = 64

	export function turn(x: number, y: number) {
		if (!controls) return
		tween = null
		controls.autoRotate = false
		controls.rotateLeft(x * TURN)
		controls.rotateUp(y * TURN)
		dirty = true
	}

	export function zoom(direction: 1 | -1) {
		if (!controls) return
		tween = null
		if (direction > 0) controls.dollyOut(ZOOM)
		else controls.dollyIn(ZOOM)
		dirty = true
	}

	export function reset() {
		if (!controls || !home) return
		tween = null
		controls.object.position.copy(home.position)
		controls.target.copy(home.target)
		dirty = true
	}

	onMount(() => {
		let gone = false
		let renderer: WebGLRenderer
		try {
			renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
		} catch (err) {
			onerror?.(err)
			return
		}
		renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
		renderer.outputColorSpace = SRGBColorSpace
		// Khronos PBR Neutral: colours as the merchant lit them, without the filmic shift that turns
		// yellow gold orange and white gems grey.
		renderer.toneMapping = NeutralToneMapping
		const canvas = renderer.domElement
		canvas.className = 'block h-full w-full'
		canvas.setAttribute('aria-hidden', 'true')
		host.appendChild(canvas)

		const scene = new Scene()
		// A soft studio room for metal to reflect: a piece of jewellery reads by its reflections, and
		// a plain light alone draws polished gold flat black.
		const pmrem = new PMREMGenerator(renderer)
		const room = new RoomEnvironment()
		const environment = pmrem.fromScene(room, 0.04).texture
		room.dispose()
		scene.environment = environment

		const camera = new PerspectiveCamera(30, 1, 0.001, 100)
		const orbit = new OrbitControls(camera, canvas)
		orbit.enablePan = false
		// Inertia and the slow turn are movement the shopper did not ask for: off under reduced motion.
		orbit.enableDamping = !reducedMotion
		orbit.dampingFactor = 0.08
		// With words to read the view turns to them instead.
		orbit.autoRotate = !reducedMotion && !focus && !engravings.length
		orbit.autoRotateSpeed = 1.5
		let dragging = false
		orbit.addEventListener('start', () => {
			orbit.autoRotate = false
			dragging = true
			// The shopper's hand wins over a turn already under way.
			tween = null
			oninteract?.()
		})
		orbit.addEventListener('end', () => (dragging = false))
		// A finger dragged up or down still scrolls the page; across, it turns the piece, and two
		// fingers pinch to zoom.
		canvas.style.touchAction = 'pan-y'

		// A mouse wheel over the piece zooms only once the shopper is working with the view (it has
		// focus); before that it scrolls the page past it as it would past a photo.
		const wheel = (e: WheelEvent) => {
			if (!host.closest('[data-viewer-stage]')?.contains(document.activeElement)) e.stopPropagation()
		}
		host.addEventListener('wheel', wheel, { capture: true })

		const resize = () => {
			const w = host.clientWidth
			const h = host.clientHeight
			if (!w || !h) return
			renderer.setSize(w, h, false)
			camera.aspect = w / h
			camera.updateProjectionMatrix()
			dirty = true
		}
		const observer = new ResizeObserver(resize)
		observer.observe(host)
		resize()

		// Every decoder from this storefront, never a CDN (src/lib/build/three-decoders.ts). Neither
		// worker starts, nor is its file fetched, unless the model is compressed that way.
		const manager = new LoadingManager()
		const decoders = `${base}${__THREE_DECODERS__}`
		const draco = new DRACOLoader(manager).setDecoderPath(`${decoders}draco/`)
		const ktx2 = new KTX2Loader(manager).setTranscoderPath(`${decoders}basis/`).detectSupport(renderer)
		const loader = new GLTFLoader(manager).setDRACOLoader(draco).setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder)

		let model: Object3D | null = null
		let layer: EngravingLayer | null = null
		let drawing = false

		// The words are drawn into a canvas in the face the page has loaded for the photo preview,
		// then read back as the mask the cut's textures are made from.
		const canvas2d = document.createElement('canvas')
		const raster: Raster = (spec) =>
			drawMask(
				spec,
				(w, h) => {
					canvas2d.width = w
					canvas2d.height = h
					const ctx = canvas2d.getContext('2d', { willReadFrequently: true })
					if (!ctx) throw new Error('No 2D canvas to draw the engraving in')
					return ctx as TextContext
				},
				document.fonts
			)

		function draw() {
			if (!layer || drawing) return
			redraw = false
			drawing = true
			const list = $state.snapshot(engravings) as Engraving[]
			const aimAt = focus ?? list.find((e) => anchors.some((a) => a.name === e.anchor))?.anchor ?? null
			layer.update(list, anchors).then(
				() => {
					drawing = false
					if (gone || !layer) return
					drawnAt = [...layer.places.values()].filter((p) => p.mesh?.visible).map((p) => p.anchor).join(' ')
					dirty = true
					if (aimAt) aim(aimAt, list)
				},
				(err) => {
					drawing = false
					if (!gone) onerror?.(err)
				}
			)
		}

		// Turns the view to read the words at an anchor: once when 3D opens, and again as the
		// shopper types or picks a place, unless it is already there.
		function aim(name: string, list: Engraving[]) {
			const anchor = anchors.find((a) => a.name === name)
			if (!anchor || !layer || !controls || dragging) return
			const place = layer.place(anchor, aspectOf(list.find((e) => e.anchor === name)?.box))
			if (!place) return onerror?.(new Error(`The model has no surface at its anchor "${name}"`))
			// The words clear of the zoom buttons down the right, and centred, so clear of the left too.
			const w = host.clientWidth
			const fillX = w > 0 ? Math.min(0.85, Math.max(0.5, (w - 2 * CONTROLS) / w)) : 0.85
			const to = focusPose(focusOf(place), camera, camera.position, 0.85, fillX)
			const from = { position: camera.position.clone(), target: orbit.target.clone() }
			// Close enough to read the words, with room to look closer still.
			orbit.minDistance = Math.min(orbit.minDistance, to.distance * 0.4)
			orbit.autoRotate = false
			if (samePose(from, to)) {
				focusedAt = name
				return
			}
			const duration = turnDuration(from, to, reducedMotion)
			if (!duration) {
				// Reduced motion: there at once.
				camera.position.copy(to.position)
				orbit.target.copy(to.target)
				orbit.update()
				dirty = true
				focusedAt = name
				return
			}
			focusedAt = ''
			tween = { from, to, start: performance.now(), duration, anchor: name }
		}

		const step: Pose = { position: new Vector3(), target: new Vector3() }
		function turning(now: number) {
			if (!tween) return false
			const t = Math.min(1, (now - tween.start) / tween.duration)
			poseAt(tween.from, tween.to, easeInOutCubic(t), step)
			camera.position.copy(step.position)
			orbit.target.copy(step.target)
			camera.lookAt(step.target)
			if (t >= 1) {
				focusedAt = tween.anchor
				tween = null
				orbit.update()
			}
			return true
		}

		loader.load(
			url,
			(gltf) => {
				if (gone) return dispose(gltf.scene)
				model = gltf.scene
				scene.add(model)
				model.updateMatrixWorld(true)
				// Framed whole, from a little above and to one side, so the first look shows its depth.
				const box = new Box3().setFromObject(model)
				const center = box.getCenter(new Vector3())
				const radius = Math.max(box.getSize(new Vector3()).length() / 2, 1e-4)
				const vFov = MathUtils.degToRad(camera.fov)
				const fit = Math.min(vFov, 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect))
				const distance = (radius / Math.sin(fit / 2)) * 1.08
				camera.near = distance / 100
				camera.far = distance * 100
				camera.updateProjectionMatrix()
				camera.position.copy(center).add(new Vector3().setFromSpherical(new Spherical(distance, MathUtils.degToRad(72), MathUtils.degToRad(28))))
				orbit.target.copy(center)
				orbit.minDistance = radius * 1.15
				orbit.maxDistance = distance * 2.5
				orbit.update()
				home = { position: camera.position.clone(), target: center.clone() }
				controls = orbit
				const pixels = Math.max(host.clientWidth, host.clientHeight) * Math.min(window.devicePixelRatio || 1, 2)
				layer = new EngravingLayer(model, {
					raster,
					// Sharp at the size the words are read at; a phone's stage needs no more than 1024.
					textureSize: Math.min(renderer.capabilities.maxTextureSize, pixels > 1100 ? 2048 : 1024),
					anisotropy: renderer.capabilities.getMaxAnisotropy()
				})
				redraw = true
				dirty = true
				onready?.()
			},
			(e) => {
				if (e.lengthComputable && e.total) onprogress?.(e.loaded / e.total)
			},
			(err) => {
				if (!gone) onerror?.(err)
			}
		)

		// A face, or a subset of it such as Devanagari, arriving later draws the words again.
		const fontsLoaded = () => {
			layer?.forgetDrawn()
			redraw = true
		}
		document.fonts?.addEventListener?.('loadingdone', fontsLoaded)

		renderer.setAnimationLoop((now) => {
			if (redraw) draw()
			// update() is true while the piece is still turning (inertia, the slow turn): draw only then.
			const moved = turning(now ?? performance.now()) || orbit.update()
			if (!moved && !dirty) return
			dirty = false
			renderer.render(scene, camera)
		})

		const lost = (e: Event) => {
			e.preventDefault()
			onerror?.(new Error('WebGL context lost'))
		}
		canvas.addEventListener('webglcontextlost', lost)

		return () => {
			gone = true
			controls = null
			manager.abort()
			renderer.setAnimationLoop(null)
			observer.disconnect()
			host.removeEventListener('wheel', wheel, { capture: true })
			canvas.removeEventListener('webglcontextlost', lost)
			document.fonts?.removeEventListener?.('loadingdone', fontsLoaded)
			orbit.dispose()
			layer?.dispose()
			layer = null
			canvas2d.width = canvas2d.height = 0
			if (model) dispose(model)
			environment.dispose()
			pmrem.dispose()
			draco.dispose()
			ktx2.dispose()
			renderer.dispose()
			renderer.forceContextLoss()
			canvas.remove()
		}
	})

	// A phone holds only a few WebGL contexts and little memory: everything the model brought goes
	// when the view closes.
	function dispose(root: Object3D) {
		root.traverse((node) => {
			const mesh = node as Mesh
			if (!mesh.isMesh) return
			mesh.geometry?.dispose()
			for (const material of ([] as Material[]).concat(mesh.material ?? [])) {
				for (const value of Object.values(material)) if ((value as Texture | null)?.isTexture) (value as Texture).dispose()
				material.dispose()
			}
		})
	}
</script>

<!-- The words are cut into the model itself; the customizer says them in words beside it. -->
<div bind:this={host} class="absolute inset-0" data-engraved={drawnAt} data-focused={focusedAt}></div>
