import React, { useState, useRef } from 'react'
import { UploadCloud, FileCheck, AlertCircle } from 'lucide-react'
import { cn } from '../../lib/utils'

interface DropzoneProps {
  /** Callback triggered when valid files pass verification */
  onFilesAccepted: (files: File[]) => void
  /** List of permitted MIME formats (like ['text/plain', 'application/pdf']) */
  acceptedMimeTypes?: string[]
  /** Maximum file size constraint in bytes. Defaults to 10MB */
  maxSizeInBytes?: number
}

/**
 * COMPONENT SUMMARY:
 * Handles binary file staging (like document ingestion for local RAG contexts).
 * Uses CSS transitions and conditional boundaries instead of layout-breaking shifts.
 */
export function Dropzone({ onFilesAccepted, acceptedMimeTypes, maxSizeInBytes = 10 * 1024 * 1024 }: DropzoneProps) {
  const [isDragActive, setIsDragActive] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const processFiles = (fileList: FileList | null) => {
    if (!fileList) return
    setErrorMessage(null)
    const filesArray = Array.from(fileList)
    const validFiles: File[] = []

    for (const file of filesArray) {
      if (acceptedMimeTypes && !acceptedMimeTypes.includes(file.type)) {
        setErrorMessage(`Invalid format: ${file.name}.`)
        return
      }
      if (file.size > maxSizeInBytes) {
        setErrorMessage(`Exceeds limit: ${file.name}.`)
        return
      }
      validFiles.push(file)
    }
    if (validFiles.length > 0) onFilesAccepted(validFiles)
  }

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setIsDragActive(true) }}
      onDragLeave={() => setIsDragActive(false)}
      onDrop={(e) => { e.preventDefault(); setIsDragActive(false); processFiles(e.dataTransfer.files) }}
      onClick={() => fileInputRef.current?.click()}
      className={cn(
        "w-full h-full min-h-[140px] border-2 border-dashed rounded-xl p-6 flex flex-col items-center justify-center text-center cursor-pointer transition select-none group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50",
        isDragActive ? "border-emerald-500 bg-emerald-950/10" : "border-stroke bg-surface-card hover:border-stroke-hover"
      )}
    >
      <input type="file" ref={fileInputRef} onChange={(e) => processFiles(e.target.files)} className="hidden" multiple />
      
      <div className="flex flex-col items-center justify-center flex-1 w-full">
        <UploadCloud className="h-5 w-5 text-txt-muted group-hover:text-txt-primary mb-2 transition shrink-0" />
        <p className="text-xs font-medium text-txt-primary">
          Drag context vectors, or <span className="text-emerald-400 group-hover:underline">browse locally</span>
        </p>
      </div>

      {errorMessage && (
        <div className="mt-3 flex items-center gap-1.5 text-[11px] text-red-400 bg-badge-error-bg border border-red-900/30 px-2.5 py-1.5 rounded-lg animate-fade-in shrink-0">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}
    </div>
  )
}
