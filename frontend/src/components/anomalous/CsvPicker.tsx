// DEPRECIATED!
// ALL FUNCTIONALITY WAS INTEGRATED INTO:
// src/components/layout and src/components/ui
// CHECK docs/ComponentRegistry.md FOR OVERVIEW
// This file expanded src/components/ui/Dropzone.tsx

import { useRef, useState } from 'react'
import { Share, AlertTriangle } from 'lucide-react'

// "Choose CSV file" box from the Figma design. Supports click-to-browse and
// drag-and-drop. It checks the file EXTENSION rather than the MIME type,
// because browsers report CSV MIME types inconsistently (text/csv,
// application/vnd.ms-excel, or nothing at all on some Windows machines).
//
// The error text matches the Closure Plan scenario "Rejecting an
// unsupported file type".
export function CsvPicker({ onFile }: { onFile: (file: File) => void }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleFiles = (files: FileList | null) => {
    const file = files?.[0]
    if (!file) return
    if (!file.name.toLowerCase().endsWith('.csv')) {
      setError('This file type is not supported. Please choose a .csv file.')
      return
    }
    setError(null)
    onFile(file)
    // Clear the input so choosing the same file again still triggers onChange
    if (inputRef.current) inputRef.current.value = ''
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setIsDragging(true)
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setIsDragging(false)
          handleFiles(e.dataTransfer.files)
        }}
        className={`flex h-[110px] w-full items-center justify-center gap-10 rounded-[14px] border border-dotted transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--an-blue)] ${
          isDragging ? 'border-[var(--an-blue)] bg-white/5' : 'border-[var(--an-line)] hover:bg-white/5'
        }`}
      >
        <Share className="h-10 w-10 shrink-0" strokeWidth={1.5} aria-hidden="true" />
        <span className="text-[38px] font-bold">{isDragging ? 'Drop to upload' : 'Choose CSV file'}</span>
      </button>

      <input
        ref={inputRef}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={(e) => handleFiles(e.target.files)}
      />

      {error && (
        <p role="alert" className="mt-3 flex items-center gap-2 text-[18px] text-[var(--an-red-text)]">
          <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}
    </div>
  )
}
