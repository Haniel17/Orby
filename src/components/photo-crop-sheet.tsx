'use client'

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type WheelEvent } from 'react'
import { Minus, Move, Plus, RotateCcw } from 'lucide-react'
import { clampCrop, croppedDataUrl, ZOOM_MAX, type Crop } from '@/lib/photo'

const FRAME = 272 // the square the picture is cropped in, in CSS px
const START: Crop = { zoom: 1, x: 0, y: 0 }
const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'

// Drag to move, slider, wheel or +/- to zoom, arrow keys to nudge. `source` is a new file or the current photo's data
// URL; null keeps the sheet closed. Native modal dialog, as the other sheets: a bottom sheet on phones, centred from md.
export function PhotoCropSheet({
  source,
  onSave,
  onClose,
}: {
  source: Blob | string | null
  onSave: (dataUrl: string) => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  })
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (source && !d.open) d.showModal()
    if (!source && d.open) d.close()
  }, [source])
  useEffect(() => {
    const d = ref.current
    if (!d) return
    const onNativeClose = () => onCloseRef.current()
    d.addEventListener('close', onNativeClose)
    return () => d.removeEventListener('close', onNativeClose)
  }, [])

  return (
    <dialog
      ref={ref}
      aria-labelledby="crop-title"
      className="sheet m-0 max-h-[92dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-3xl border-0 bg-surface p-0 text-text inset-x-0 top-auto bottom-0 backdrop:bg-black/60 md:inset-0 md:m-auto md:h-fit md:max-w-md md:rounded-card"
    >
      {source && (
        <Cropper key={typeof source === 'string' ? source.length : source.size} source={source} onSave={onSave} onClose={onClose} />
      )}
    </dialog>
  )
}

function Cropper({ source, onSave, onClose }: { source: Blob | string; onSave: (dataUrl: string) => void; onClose: () => void }) {
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [crop, setCrop] = useState<Crop>(START)
  const drag = useRef<{ id: number; x: number; y: number; from: Crop } | null>(null)

  useEffect(() => {
    let live = true
    let objectUrl: string | null = null
    let made: ImageBitmap | null = null
    ;(async () => {
      try {
        const blob = typeof source === 'string' ? await (await fetch(source)).blob() : source
        made = await createImageBitmap(blob)
        objectUrl = URL.createObjectURL(blob)
        if (!live) return made.close()
        setBitmap(made)
        setUrl(objectUrl)
      } catch {
        if (live) setFailed(true)
      }
    })()
    return () => {
      live = false
      made?.close()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [source])

  const w = bitmap?.width ?? 1
  const h = bitmap?.height ?? 1
  const set = (c: Crop) => setCrop(clampCrop(w, h, FRAME, c))
  const zoomBy = (f: number) => set({ ...crop, zoom: crop.zoom * f })

  function down(e: PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, from: crop }
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    // The frame may be drawn smaller than FRAME on a narrow phone; move by the same share of it.
    const k = FRAME / e.currentTarget.clientWidth
    set({ ...d.from, x: d.from.x + (e.clientX - d.x) * k, y: d.from.y + (e.clientY - d.y) * k })
  }
  function key(e: KeyboardEvent<HTMLDivElement>) {
    const step = e.shiftKey ? 24 : 6
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    }
    if (moves[e.key]) {
      e.preventDefault()
      set({ ...crop, x: crop.x + moves[e.key][0], y: crop.y + moves[e.key][1] })
    } else if (e.key === '+' || e.key === '=') zoomBy(1.1)
    else if (e.key === '-') zoomBy(1 / 1.1)
  }
  function wheel(e: WheelEvent<HTMLDivElement>) {
    zoomBy(e.deltaY < 0 ? 1.06 : 1 / 1.06)
  }

  // The picture as it will be cropped: covering the frame, scaled and moved, as percentages so a smaller frame matches.
  const cover = FRAME / Math.min(w, h)
  const pw = ((w * cover * crop.zoom) / FRAME) * 100
  const ph = ((h * cover * crop.zoom) / FRAME) * 100

  return (
    <div className="flex flex-col gap-5 p-5 md:p-6">
      <div className="mx-auto h-1.5 w-10 rounded-pill bg-border md:hidden" aria-hidden="true" />
      <div>
        <h2 id="crop-title" className="text-xl font-semibold text-text">
          Adjust your picture
        </h2>
        <p className="mt-1 text-sm text-muted">Drag to move it, zoom to fit. The circle is what everyone sees.</p>
      </div>

      {failed ? (
        <p role="alert" className="rounded-2xl bg-surface-2 p-4 text-sm text-danger">
          That file could not be read as a picture. Try a different one.
        </p>
      ) : (
        <div
          role="application"
          aria-label="Picture position. Drag or use the arrow keys to move, plus and minus to zoom."
          tabIndex={0}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
          onKeyDown={key}
          onWheel={wheel}
          className={`relative mx-auto aspect-square w-full max-w-68 cursor-grab [container-type:inline-size] touch-none overflow-hidden rounded-3xl bg-surface-2 select-none active:cursor-grabbing ${focusRing}`}
        >
          {url && (
            // eslint-disable-next-line @next/next/no-img-element -- a local object URL being positioned by hand
            <img
              src={url}
              alt=""
              draggable={false}
              className="pointer-events-none absolute top-1/2 left-1/2 max-w-none"
              style={{
                width: `${pw}%`,
                height: `${ph}%`,
                transform: `translate(calc(-50% + ${(crop.x / FRAME) * 100}cqw), calc(-50% + ${(crop.y / FRAME) * 100}cqw))`,
              }}
            />
          )}
          {/* Dim everything outside the circle, with a thin ring on it. */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full shadow-[0_0_0_999px_rgb(20_20_20/0.55)] ring-2 ring-white/80"
          />
          {!url && <span aria-hidden="true" className="absolute inset-0 animate-pulse bg-surface-2" />}
          {crop.zoom === 1 && crop.x === 0 && crop.y === 0 && url && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-3 left-1/2 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-pill bg-black/55 px-3 py-1 text-xs font-medium text-white"
            >
              <Move className="size-3.5" />
              Drag to move
            </span>
          )}
        </div>
      )}

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => zoomBy(1 / 1.15)}
          disabled={!bitmap || crop.zoom <= 1}
          className={`grid size-10 shrink-0 place-items-center rounded-full bg-surface-2 text-text disabled:opacity-40 ${focusRing}`}
        >
          <Minus aria-hidden="true" className="size-4" />
          <span className="sr-only">Zoom out</span>
        </button>
        <label htmlFor="crop-zoom" className="sr-only">
          Zoom
        </label>
        <input
          id="crop-zoom"
          type="range"
          min={1}
          max={ZOOM_MAX}
          step={0.01}
          value={crop.zoom}
          disabled={!bitmap}
          onChange={e => set({ ...crop, zoom: Number(e.target.value) })}
          className="min-w-0 flex-1 accent-[var(--color-accent)]"
        />
        <button
          type="button"
          onClick={() => zoomBy(1.15)}
          disabled={!bitmap || crop.zoom >= ZOOM_MAX}
          className={`grid size-10 shrink-0 place-items-center rounded-full bg-surface-2 text-text disabled:opacity-40 ${focusRing}`}
        >
          <Plus aria-hidden="true" className="size-4" />
          <span className="sr-only">Zoom in</span>
        </button>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setCrop(START)}
          disabled={!bitmap}
          className={`inline-flex min-h-11 items-center gap-1.5 rounded-pill px-3 text-sm font-semibold text-muted hover:text-text disabled:opacity-40 ${focusRing}`}
        >
          <RotateCcw aria-hidden="true" className="size-4" />
          Reset
        </button>
        <span className="flex-1" />
        <button
          type="button"
          onClick={onClose}
          className={`min-h-11 rounded-pill bg-surface-2 px-5 text-sm font-semibold text-text ${focusRing}`}
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={!bitmap}
          onClick={() => bitmap && onSave(croppedDataUrl(bitmap, FRAME, crop))}
          className={`min-h-11 rounded-pill bg-accent px-5 text-sm font-semibold text-on-accent disabled:opacity-50 ${focusRing}`}
        >
          Save
        </button>
      </div>
    </div>
  )
}
