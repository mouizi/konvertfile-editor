import React from 'react'
import { Routes, Route } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import Editor from './pages/Editor.jsx'

export default function App() {
  return (
    <>
      <Routes>
        <Route path="*" element={<Editor />} />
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