import React, { useEffect, useRef, useState } from 'react'
import { X, Trash2, Check } from 'lucide-react'
import toast from 'react-hot-toast'
import { usePdfStore } from '../../store/pdfStore.js'
import styles from './AnnotationLayer.module.css'

export default function AnnotationLayer({ pageNum, pageSize, activeTool }) {
  const {
    addAnnotation,
    updateAnnotation,
    removeAnnotation,
    editLayers,
    setActiveTool,
    signModalOpen,
    setSignModalOpen,
  } = usePdfStore()

  const svgRef = useRef(null)
  const [drawing, setDrawing] = useState(null)

  // Image/signature drag, resize & selection
  const [selectedAnnId, setSelectedAnnId] = useState(null)
  const [liveBox, setLiveBox] = useState(null) // { id, x, y, width, height }
  const dragRef = useRef(null)

  // Signature modal state
  const [signMode, setSignMode] = useState('draw')
  const [typedSig, setTypedSig] = useState('')
  const [inkColor, setInkColor] = useState('#111827')
  const sigCanvasRef = useRef(null)
  const sigDrawingRef = useRef(false)

  const isDrawable = ['highlight', 'redact', 'shape', 'draw'].includes(activeTool)

  const getPos = (e) => {
    const rect = svgRef.current.getBoundingClientRect()
    const scaleX = rect.width / pageSize.width || 1
    const scaleY = rect.height / pageSize.height || 1
    return {
      x: (e.clientX - rect.left) / scaleX,
      y: (e.clientY - rect.top) / scaleY,
    }
  }

  // Deselect image/signature when clicking outside
  useEffect(() => {
    const clear = () => setSelectedAnnId(null)
    window.addEventListener('pointerdown', clear)
    return () => window.removeEventListener('pointerdown', clear)
  }, [])

  // Handle dragging or resizing placed images/signatures
  useEffect(() => {
    if (!liveBox || !dragRef.current) return

    const onMove = (e) => {
      const pos = getPos(e)
      const d = dragRef.current
      if (!d) return

      if (d.kind === 'move') {
        setLiveBox((b) => ({
          ...b,
          x: Math.max(0, Math.min(pageSize.width - b.width, pos.x - d.offsetX)),
          y: Math.max(0, Math.min(pageSize.height - b.height, pos.y - d.offsetY)),
        }))
      } else if (d.kind === 'resize') {
        const newW = Math.max(30, Math.min(pageSize.width - d.startX, pos.x - d.startX))
        const newH = newW * d.aspect
        setLiveBox((b) => ({ ...b, width: newW, height: newH }))
      }
    }

    const onUp = () => {
      const finalBox = liveBox
      dragRef.current = null
      setLiveBox(null)
      if (finalBox) {
        updateAnnotation(pageNum, finalBox.id, {
          x: finalBox.x,
          y: finalBox.y,
          width: finalBox.width,
          height: finalBox.height,
        })
      }
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
  }, [liveBox, pageNum, pageSize, updateAnnotation])

  const handleSvgPointerDown = (e) => {
    if (!isDrawable) return
    e.stopPropagation()
    const pos = getPos(e)
    e.currentTarget.setPointerCapture(e.pointerId)

    if (activeTool === 'draw') {
      setDrawing({ kind: 'path', points: [pos] })
      return
    }
    setDrawing({ kind: 'box', startX: pos.x, startY: pos.y, x: pos.x, y: pos.y, w: 0, h: 0 })
  }

  const handleSvgPointerMove = (e) => {
    if (!drawing) return
    const pos = getPos(e)

    if (drawing.kind === 'path') {
      setDrawing((d) => (d ? { ...d, points: [...d.points, pos] } : null))
      return
    }

    setDrawing((d) =>
      d
        ? {
            ...d,
            x: Math.min(pos.x, d.startX),
            y: Math.min(pos.y, d.startY),
            w: Math.abs(pos.x - d.startX),
            h: Math.abs(pos.y - d.startY),
          }
        : null
    )
  }

  const handleSvgPointerUp = () => {
    if (!drawing) return

    if (drawing.kind === 'path') {
      if (drawing.points.length > 1) {
        addAnnotation(pageNum, {
          id: `ann-${Date.now()}`,
          type: 'path',
          points: drawing.points,
          color: '#EA580C',
          strokeWidth: 2.5,
        })
      }
      setDrawing(null)
      return
    }

    if (drawing.w < 4 || drawing.h < 4) {
      setDrawing(null)
      return
    }

    const typeMap = {
      highlight: 'highlight',
      redact: 'redact',
      shape: 'rect',
    }

    addAnnotation(pageNum, {
      id: `ann-${Date.now()}`,
      type: typeMap[activeTool] || 'rect',
      x: drawing.x,
      y: drawing.y,
      width: drawing.w,
      height: drawing.h,
      color: activeTool === 'highlight' ? '#fbbf24' : '#EA580C',
    })
    setDrawing(null)
  }

  // Typed signature rendering
  useEffect(() => {
    if (!signModalOpen || signMode !== 'type' || !sigCanvasRef.current) return
    const canvas = sigCanvasRef.current
    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    if (typedSig.trim()) {
      ctx.fillStyle = inkColor
      ctx.font = 'italic 46px Georgia, "Times New Roman", serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(typedSig.trim(), canvas.width / 2, canvas.height / 2, canvas.width - 20)
    }
  }, [signModalOpen, signMode, typedSig, inkColor])

  const getSigPos = (e) => {
    const canvas = sigCanvasRef.current
    const rect = canvas.getBoundingClientRect()
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    }
  }

  const startSigDraw = (e) => {
    if (signMode !== 'draw') return
    const canvas = sigCanvasRef.current
    canvas.setPointerCapture(e.pointerId)
    const ctx = canvas.getContext('2d')
    const p = getSigPos(e)
    ctx.strokeStyle = inkColor
    ctx.lineWidth = 3
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    ctx.moveTo(p.x, p.y)
    sigDrawingRef.current = true
  }

  const moveSigDraw = (e) => {
    if (!sigDrawingRef.current || signMode !== 'draw') return
    const ctx = sigCanvasRef.current.getContext('2d')
    const p = getSigPos(e)
    ctx.lineTo(p.x, p.y)
    ctx.stroke()
  }

  const endSigDraw = () => {
    sigDrawingRef.current = false
  }

  const clearSig = () => {
    if (sigCanvasRef.current) {
      sigCanvasRef.current.getContext('2d').clearRect(0, 0, sigCanvasRef.current.width, sigCanvasRef.current.height)
    }
    setTypedSig('')
  }

  const placeSignature = () => {
    if (!sigCanvasRef.current) return
    const dataUrl = sigCanvasRef.current.toDataURL('image/png')
    const w = 160
    const h = w * (sigCanvasRef.current.height / sigCanvasRef.current.width)
    const id = `ann-${Date.now()}`

    addAnnotation(pageNum, {
      id,
      type: 'image',
      x: Math.max(12, (pageSize.width - w) / 2),
      y: Math.max(12, (pageSize.height - h) / 2),
      width: w,
      height: h,
      dataUrl,
    })
    setSignModalOpen(false)
    setTypedSig('')
    setSelectedAnnId(id)
    setActiveTool('select')
    toast.success('Signature added — drag to move or resize')
  }

  const annotations = editLayers[pageNum]?.annotations || []

  const fillMap = {
    highlight: 'rgba(251,191,36,0.35)',
    redact: 'rgba(0,0,0,1)',
    rect: 'rgba(234,88,12,0.08)',
  }
  const strokeMap = {
    highlight: 'rgba(251,191,36,0.6)',
    redact: 'transparent',
    rect: '#EA580C',
  }

  return (
    <>
      <svg
        ref={svgRef}
        className={`${styles.svg} ${isDrawable ? styles.drawable : ''}`}
        width={pageSize.width}
        height={pageSize.height}
        style={{
          pointerEvents: isDrawable ? 'all' : 'none',
          touchAction: isDrawable ? 'none' : 'auto',
          cursor: isDrawable ? 'crosshair' : 'default',
        }}
        onPointerDown={handleSvgPointerDown}
        onPointerMove={handleSvgPointerMove}
        onPointerUp={handleSvgPointerUp}
        onPointerCancel={handleSvgPointerUp}
      >
        {annotations.map((ann) => {
          if (ann.type === 'path' && ann.points?.length > 1) {
            return (
              <polyline
                key={ann.id}
                fill="none"
                stroke={ann.color || '#EA580C'}
                strokeWidth={ann.strokeWidth || 2.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                points={ann.points.map((p) => `${p.x},${p.y}`).join(' ')}
              />
            )
          }

          if (ann.type === 'image' && ann.dataUrl) {
            const box = liveBox?.id === ann.id ? liveBox : ann
            const isSel = selectedAnnId === ann.id
            return (
              <g
                key={ann.id}
                style={{ pointerEvents: isDrawable ? 'none' : 'all', cursor: 'move' }}
                onPointerDown={(e) => {
                  e.stopPropagation()
                  setSelectedAnnId(ann.id)
                  const pos = getPos(e)
                  dragRef.current = {
                    kind: 'move',
                    offsetX: pos.x - box.x,
                    offsetY: pos.y - box.y,
                  }
                  setLiveBox({ id: ann.id, x: box.x, y: box.y, width: box.width, height: box.height })
                }}
              >
                <image
                  href={ann.dataUrl}
                  x={box.x}
                  y={box.y}
                  width={box.width}
                  height={box.height}
                  preserveAspectRatio="none"
                />
                {isSel && (
                  <>
                    <rect
                      x={box.x}
                      y={box.y}
                      width={box.width}
                      height={box.height}
                      fill="transparent"
                      stroke="#EA580C"
                      strokeWidth={1.5}
                      strokeDasharray="4 2"
                    />
                    {/* Bottom-right resize handle */}
                    <rect
                      x={box.x + box.width - 7}
                      y={box.y + box.height - 7}
                      width={14}
                      height={14}
                      rx={2}
                      fill="#EA580C"
                      stroke="#ffffff"
                      strokeWidth={1.5}
                      style={{ cursor: 'nwse-resize' }}
                      onPointerDown={(e) => {
                        e.stopPropagation()
                        dragRef.current = {
                          kind: 'resize',
                          startX: box.x,
                          aspect: box.height / box.width,
                        }
                        setLiveBox({ id: ann.id, x: box.x, y: box.y, width: box.width, height: box.height })
                      }}
                    />
                    {/* Top-right delete button */}
                    <g
                      style={{ cursor: 'pointer' }}
                      onPointerDown={(e) => {
                        e.stopPropagation()
                        removeAnnotation(pageNum, ann.id)
                        setSelectedAnnId(null)
                        toast.success('Removed')
                      }}
                    >
                      <circle cx={box.x + box.width} cy={box.y} r={9} fill="#dc2626" stroke="#ffffff" strokeWidth={1.5} />
                      <line x1={box.x + box.width - 3.5} y1={box.y - 3.5} x2={box.x + box.width + 3.5} y2={box.y + 3.5} stroke="#ffffff" strokeWidth={1.8} />
                      <line x1={box.x + box.width + 3.5} y1={box.y - 3.5} x2={box.x + box.width - 3.5} y2={box.y + 3.5} stroke="#ffffff" strokeWidth={1.8} />
                    </g>
                  </>
                )}
              </g>
            )
          }

          return (
            <rect
              key={ann.id}
              x={ann.x}
              y={ann.y}
              width={ann.width}
              height={ann.height}
              fill={fillMap[ann.type] || 'rgba(234,88,12,0.1)'}
              stroke={strokeMap[ann.type] || '#EA580C'}
              strokeWidth={ann.type === 'redact' ? 0 : 1.5}
              rx={ann.type === 'rect' ? 2 : 0}
            />
          )
        })}

        {drawing?.kind === 'path' && drawing.points.length > 1 && (
          <polyline
            fill="none"
            stroke="#EA580C"
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            points={drawing.points.map((p) => `${p.x},${p.y}`).join(' ')}
          />
        )}

        {drawing?.kind === 'box' && (
          <rect
            x={drawing.x}
            y={drawing.y}
            width={drawing.w}
            height={drawing.h}
            fill={activeTool === 'highlight' ? 'rgba(251,191,36,0.3)' : activeTool === 'redact' ? 'rgba(0,0,0,0.7)' : 'rgba(234,88,12,0.08)'}
            stroke={activeTool === 'highlight' ? '#fbbf24' : activeTool === 'redact' ? 'transparent' : '#EA580C'}
            strokeWidth={1.5}
            strokeDasharray={activeTool === 'shape' ? '4 2' : 'none'}
            rx={2}
          />
        )}
      </svg>

      {signModalOpen && (
        <div
          onClick={() => setSignModalOpen(false)}
          style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            padding: 16, zIndex: 100,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%', maxWidth: 420, background: '#ffffff',
              borderRadius: 12, border: '1px solid #e4e4e7', padding: 18,
              boxShadow: '0 20px 50px rgba(0,0,0,0.2)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <strong style={{ fontSize: 15, color: '#18181b' }}>Create Signature</strong>
              <button onClick={() => setSignModalOpen(false)} style={{ color: '#71717a', padding: 4 }}>
                <X size={16} />
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <div style={{ display: 'flex', gap: 4, background: '#f4f4f5', padding: 3, borderRadius: 8 }}>
                {['draw', 'type'].map((m) => (
                  <button
                    key={m}
                    onClick={() => { setSignMode(m); clearSig() }}
                    style={{
                      padding: '4px 10px', fontSize: 12, fontWeight: 500, borderRadius: 6,
                      background: signMode === m ? '#ffffff' : 'transparent', color: '#18181b',
                      boxShadow: signMode === m ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
                    }}
                  >
                    {m === 'draw' ? 'Draw' : 'Type'}
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', gap: 6 }}>
                {['#111827', '#1D4ED8', '#EA580C'].map((c) => (
                  <button
                    key={c}
                    onClick={() => setInkColor(c)}
                    style={{
                      width: 16, height: 16, borderRadius: '50%', background: c,
                      outline: inkColor === c ? '2px solid #18181b' : 'none', outlineOffset: 2,
                    }}
                  />
                ))}
              </div>
            </div>

            {signMode === 'type' && (
              <input
                type="text"
                value={typedSig}
                onChange={(e) => setTypedSig(e.target.value)}
                placeholder="Type your name..."
                style={{
                  width: '100%', marginBottom: 8, padding: '8px 10px',
                  fontSize: 13, borderRadius: 8, border: '1px solid #d4d4d8',
                }}
              />
            )}

            <canvas
              ref={sigCanvasRef}
              width={380}
              height={130}
              onPointerDown={startSigDraw}
              onPointerMove={moveSigDraw}
              onPointerUp={endSigDraw}
              onPointerCancel={endSigDraw}
              style={{
                width: '100%', height: 130, border: '1px dashed #d4d4d8', borderRadius: 8,
                background: '#fafafa', touchAction: 'none', cursor: 'crosshair', display: 'block',
              }}
            />

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 }}>
              <button
                onClick={clearSig}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, color: '#71717a' }}
              >
                <Trash2 size={14} /> Clear
              </button>
              <button
                onClick={placeSignature}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 6,
                  padding: '8px 14px', background: '#EA580C', color: '#ffffff',
                  fontSize: 13, fontWeight: 500, borderRadius: 8,
                }}
              >
                <Check size={14} /> Place Signature
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}