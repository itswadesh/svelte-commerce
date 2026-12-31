import { addLayer, coverBox, coverSlot, layerId, removeLayer, type ImageLayer } from './document'
import type { Designer } from './designer.svelte'
import { photoCap, preparePhoto, shopperMessage, upload } from './service'

export const PHOTO_FAILED = 'Your photo could not be uploaded. Please try again.'
export const PHOTO_TOO_LARGE = 'This photo is too large to upload. Choose a smaller one.'

/**
 * A photo the shopper chose, uploaded and laid on the side shown: covering the print area, or
 * cropped to fill one of the template's boxes, replacing what was in it. Answers what to tell the
 * shopper when it fails, or ''.
 */
export async function addPhotoFile(designer: Designer, file: File, slotId?: string): Promise<string> {
	const surface = designer.surface
	if (!surface) return PHOTO_FAILED
	try {
		const { blob, picture } = await preparePhoto(file, photoCap(designer.setup))
		const sent = await upload(blob, blob.type === 'image/png' ? 'photo.png' : 'photo.jpg').catch((err) => {
			picture.close()
			throw err
		})
		designer.addPhoto(sent.uploadId, picture)
		if (Math.min(sent.width, sent.height) < designer.setup.minPhotoPx) {
			designer.lowResPhotos = { ...designer.lowResPhotos, [sent.uploadId]: { width: sent.width, height: sent.height } }
		}
		const slot = slotId ? surface.template?.photoSlots.find((s) => s.id === slotId) : undefined
		const box = slot ? coverSlot(slot, sent.width, sent.height) : coverBox(surface.printArea, sent.width, sent.height)
		const layer: ImageLayer = { id: layerId('image'), type: 'image', upload_id: sent.uploadId, rotation: 0, opacity: 1, ...(slot ? { slot: slot.id } : {}), ...box }
		// A box holds one photo: a new one takes the old one's place in one step, which one Undo takes back.
		const old = slot && designer.doc.layers.find((l) => l.slot === slot.id)
		designer.apply(addLayer(old ? removeLayer(designer.doc, old.id) : designer.doc, layer))
		designer.selectedId = layer.id
		return ''
	} catch (err) {
		return shopperMessage(err, PHOTO_FAILED, PHOTO_TOO_LARGE)
	}
}
