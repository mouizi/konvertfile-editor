import React from 'react'
import { Routes, Route } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import Editor from './pages/Editor.jsx'
import Tools from './pages/Tools.jsx'
import MultiPageLayout from './pages/MultiPageLayout.jsx'
import ImageToPdf from './pages/ImageToPdf.jsx'

export default function App() {
  return (
    <>
      <Routes>
        <Route path="/" element={<Editor />} />
        <Route path="/editor" element={<Editor />} />
        <Route path="/tools" element={<Tools />} />
        <Route path="/tools/multi-page-layout" element={<MultiPageLayout />} />
        <Route path="/tools/image-to-pdf" element={<ImageToPdf />} />
        <Route path="/tools/:toolId" element={<Tools />} />
      </Routes>
      <Toaster
        position="bottom-center"
        toastOptions={{
          style: {
            background: '#ffffff',
            color: '#18181b',
            border: '1px solid #e4e4e7',
            fontFamily: "'DM Sans', sans-serif",
            fontSize: '13px',
            borderRadius: '8px',
            boxShadow: '0 4px 16px rgba(0,0,0,0.08)',
          },
          success: { iconTheme: { primary: '#059669', secondary: '#ffffff' } },
          error:   { iconTheme: { primary: '#ea580c', secondary: '#ffffff' } },
        }}
      />
    </>
  )
}