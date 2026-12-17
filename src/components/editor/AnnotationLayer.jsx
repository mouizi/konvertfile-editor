import React, { useEffect, useRef, useState } from 'react'
import { X, Trash2, Check } from 'lucide-react'
import { usePdfStore } from '../../store/pdfStore.js'
import styles from './AnnotationLayer.module.css'

export default function AnnotationLayer({ pageNum, pageSize, activeTool }) {
  const { addAnnotation, editLayers, setActiveTool } = usePdfStore()
  const svgRef = useRef(null)
  const fileInputRef = useRef(null)
  const pendingImgPosRef = useRef({ x: 100, y: 100 })

  const [drawing, setDrawing] = useState(null)

  // Signature modal state
  const [signPos, setSignPos] = useState(null)
  const [signMode, setSignMode] = useState('draw')
  const [typedSig, setTypedSig] = useState('')
  const [inkColor, setInkColor] = useState('#111827')
  const sigCanvasRef = useRef(null)
  const sigDrawingRef = useRef(false)

  const isInteractive = ['highlight', 'redact', 'shape', 'draw', 'image', 'sign'].includes(activeTool)

  const getPos = (e) => {
    const rect = svgRef.current.getBoundingClientRect()
    const scaleX = rect.width / pageSize.width || 1
    const scaleY = rect.height / pageSize.height || 1
    return {
      x: (e.clientX - rect.left) / scaleX,
      y: (e.clientY - rect.top) / scaleY,
    }
  }

  const handlePointerDown = (e) => {
    if (!isInteractive) return
    e.stopPropagation()
    const pos = getPos(e)

    if (activeTool === 'image') {
      pendingImgPosRef.current = pos
      fileInputRef.current?.click()
      return
    }

    if (activeTool === 'sign') {
      setSignPos(pos)
      setTypedSig('')
      return
    }

    e.currentTarget.setPointerCapture(e.pointerId)

    if (activeTool === 'draw') {
      setDrawing({ kind: 'path', points: [pos] })
      return
    }

    setDrawing({ kind: 'box', startX: pos.x, startY: pos.y, x: pos.x, y: pos.y, w: 0, h: 0 })
  }

  const handlePointerMove = (e) => {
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

  const handlePointerUp = () => {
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

  // Image file handler
  const onPickImage = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    const bmp = await createImageBitmap(file)
    const canvas = document.createElement('canvas')
    canvas.width = bmp.width
    canvas.height = bmp.height
    canvas.getContext('2d').drawImage(bmp, 0, 0)
    const dataUrl = canvas.toDataURL('image/png')

    const w = Math.min(180, pageSize.width * 0.35)
    const h = w * (bmp.height / bmp.width)
    const pos = pendingImgPosRef.current

    addAnnotation(pageNum, {
      id: `ann-${Date.now()}`,
      type: 'image',
      x: Math.max(0, Math.min(pageSize.width - w, pos.x - w / 2)),
      y: Math.max(0, Math.min(pageSize.height - h, pos.y - h / 2)),
      width: w,
      height: h,
      dataUrl,
    })
    setActiveTool('select')
  }

  // Typed signature rendering
  useEffect(() => {
    if (!signPos || signMode !== 'type' || !sigCanvasRef.current) return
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
  }, [signPos, signMode, typedSig, inkColor])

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
    if (!sigCanvasRef.current || !signPos) return
    const dataUrl = sigCanvasRef.current.toDataURL('image/png')
    const w = 150
    const h = w * (sigCanvasRef.current.height / sigCanvasRef.current.width)

    addAnnotation(pageNum, {
      id: `ann-${Date.now()}`,
      type: 'image',
      x: Math.max(0, Math.min(pageSize.width - w, signPos.x - w / 2)),
      y: Math.max(0, Math.min(pageSize.height - h, signPos.y - h / 2)),
      width: w,
      height: h,
      dataUrl,
    })
    setSignPos(null)
    setActiveTool('select')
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
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={onPickImage}
      />

      <svg
        ref={svgRef}
        className={`${styles.svg} ${isInteractive ? styles.drawable : ''}`}
        width={pageSize.width}
        height={pageSize.height}
        style={{
          pointerEvents: isInteractive ? 'all' : 'none',
          touchAction: isInteractive ? 'none' : 'auto',
          cursor: activeTool === 'image' || activeTool === 'sign' ? 'pointer' : isInteractive ? 'crosshair' : 'default',
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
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
            return (
              <image
                key={ann.id}
                href={ann.dataUrl}
                x={ann.x}
                y={ann.y}
                width={ann.width}
                height={ann.height}
                preserveAspectRatio="none"
              />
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

      {/* Signature Pad Popup */}
      {signPos && (
        <div
          onClick={() => setSignPos(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
            zIndex: 100,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 420,
              background: '#ffffff',
              borderRadius: 12,
              border: '1px solid #e4e4e7',
              padding: 18,
              boxShadow: '0 20px 50px rgba(0,0,0,0.2)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <strong style={{ fontSize: 15, color: '#18181b' }}>Create Signature</strong>
              <button onClick={() => setSignPos(null)} style={{ color: '#71717a', padding: 4 }}>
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
                      padding: '4px 10px',
                      fontSize: 12,
                      fontWeight: 500,
                      borderRadius: 6,
                      background: signMode === m ? '#ffffff' : 'transparent',
                      color: '#18181b',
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
                      width: 16,
                      height: 16,
                      borderRadius: '50%',
                      background: c,
                      outline: inkColor === c ? '2px solid #18181b' : 'none',
                      outlineOffset: 2,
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
                  width: '100%',
                  marginBottom: 8,
                  padding: '8px 10px',
                  fontSize: 13,
                  borderRadius: 8,
                  border: '1px solid #d4d4d8',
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
                width: '100%',
                height: 130,
                border: '1px dashed #d4d4d8',
                borderRadius: 8,
                background: '#fafafa',
                touchAction: 'none',
                cursor: 'crosshair',
                display: 'block',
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
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '8px 14px',
                  background: '#EA580C',
                  color: '#ffffff',
                  fontSize: 13,
                  fontWeight: 500,
                  borderRadius: 8,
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