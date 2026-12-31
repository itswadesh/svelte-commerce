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
	import { placeEngravings, type Engraving, type ViewAnchor } from '$lib/product/views-3d'

	let {
		url,
		anchors = [],
		engravings = [],
		reducedMotion = false,
		onready,
		onerror,
		onprogress,
		oninteract
	}: {
		url: string
		anchors?: ViewAnchor[]
		engravings?: Engraving[]
		reducedMotion?: boolean
		onready?: () => void
		onerror?: (err: unknown) => void
		onprogress?: (fraction: number) => void
		oninteract?: () => void
	} = $props()

	let host: HTMLDivElement
	const placed = $derived(placeEngravings(anchors, engravings))
	let labels: HTMLElement[] = $state([])
	// New or changed engravings are placed on the next frame.
	$effect(() => {
		void placed
		dirty = true
	})

	// Set once the model is up; the arrow keys, the zoom buttons and Reset go through these.
	let controls: OrbitControls | null = null
	let home: { position: Vector3; target: Vector3 } | null = null
	let dirty = true

	const TURN = MathUtils.degToRad(15)
	const ZOOM = 1.25

	export function turn(x: number, y: number) {
		if (!controls) return
		controls.autoRotate = false
		controls.rotateLeft(x * TURN)
		controls.rotateUp(y * TURN)
		dirty = true
	}

	export function zoom(direction: 1 | -1) {
		if (!controls) return
		if (direction > 0) controls.dollyOut(ZOOM)
		else controls.dollyIn(ZOOM)
		dirty = true
	}

	export function reset() {
		if (!controls || !home) return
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
		orbit.autoRotate = !reducedMotion
		orbit.autoRotateSpeed = 1.5
		orbit.addEventListener('start', () => {
			orbit.autoRotate = false
			oninteract?.()
		})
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
		const worldAnchor = new Vector3()
		const toCamera = new Vector3()
		const normal = new Vector3()

		function placeLabels() {
			if (!model || !labels.length) return
			const w = host.clientWidth
			const h = host.clientHeight
			placed.forEach((p, i) => {
				const el = labels[i]
				if (!el) return
				worldAnchor.fromArray(p.anchor.position).applyMatrix4(model!.matrixWorld)
				normal.fromArray(p.anchor.normal).transformDirection(model!.matrixWorld)
				toCamera.copy(camera.position).sub(worldAnchor)
				const facing = normal.dot(toCamera) >= 0
				worldAnchor.project(camera)
				el.style.transform = `translate(${((worldAnchor.x + 1) / 2) * w}px, ${((1 - worldAnchor.y) / 2) * h}px) translate(-50%, -50%)`
				// The far side of the piece shows its engraving faintly rather than through the metal.
				el.style.opacity = facing ? '1' : '0.25'
			})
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

		renderer.setAnimationLoop(() => {
			// update() is true while the piece is still turning (inertia, the slow turn): draw only then.
			const moved = orbit.update()
			if (!moved && !dirty) return
			dirty = false
			renderer.render(scene, camera)
			placeLabels()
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
			orbit.dispose()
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

<div bind:this={host} class="absolute inset-0">
	{#each placed as p, i (p.key)}
		<!-- A minimal label at the model's named anchor; the customizer may draw its own. -->
		<span
			bind:this={labels[i]}
			class="pointer-events-none absolute left-0 top-0 whitespace-nowrap rounded-sm bg-background/85 px-1.5 py-0.5 text-xs font-medium text-foreground shadow-sm"
			data-engraving={p.anchor.name}>{p.text}</span
		>
	{/each}
</div>
