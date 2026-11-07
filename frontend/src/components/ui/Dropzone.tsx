import React, { useState, useRef } from 'react'
import { UploadCloud, AlertCircle } from 'lucide-react'
import { cn } from '../../lib/utils'

interface DropzoneProps {
  /** Hand-off stream executing context ingestion when valid files pass verification */
  onFilesAccepted: (files: File[]) => void
  /** Strict formats filter list of permitted MIME formats or extensions (e.g. ['text/plain', 'text/csv']) */
  acceptedMimeTypes?: string[]
  /** File capacity safety ceiling constraint in bytes. Defaults to 10MB (10485760 bytes). */
  maxSizeInBytes?: number
  /** Primary call-to-action text prompt message */
  promptMessage?: string
  /** Secondary small layout parameter tracking details below the main prompt */
  helperMessage?: string
  /** Structural class extension hooks for broad external layout adjustments */
  className?: string
}

/**
 * COMPONENT SUMMARY:
 * Universal drag-and-drop uploader layout panel.
 * Intercepts data arrays locally, executing rapid format checks before committing files to memory.
 */
export function Dropzone({ 
  onFilesAccepted, 
  acceptedMimeTypes, 
  maxSizeInBytes = 10 * 1024 * 1024,
  promptMessage = "Drag and drop logs here, or",
  helperMessage = "Supports structured data and text streams up to 10MB",
  className
}: DropzoneProps) {
  const [isDragActive, setIsDragActive] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const processFiles = (fileList: FileList | null) => {
    if (!fileList) return
    setErrorMessage(null)
    const filesArray = Array.from(fileList)
    const validFiles: File[] = []

    for (const file of filesArray) {
      // Basic type validation checking MIME type or matching file extensions
      const fileExtension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase()
      const isMimeValid = acceptedMimeTypes && acceptedMimeTypes.includes(file.type)
      const isExtValid = acceptedMimeTypes && acceptedMimeTypes.includes(fileExtension)

      if (acceptedMimeTypes && !isMimeValid && !isExtValid) {
        setErrorMessage(`Invalid format: ${file.name}.`)
        return
      }
      if (file.size > maxSizeInBytes) {
        const sizeMb = (maxSizeInBytes / (1024 * 1024)).toFixed(0)
        setErrorMessage(`Exceeds limit: Max capacity is ${sizeMb}MB.`)
        return
      }
      validFiles.push(file)
    }
    if (validFiles.length > 0) onFilesAccepted(validFiles)
  }

  return (
    <button
      type="button"
      onDragOver={(e) => { e.preventDefault(); setIsDragActive(true) }}
      onDragLeave={() => setIsDragActive(false)}
      onDrop={(e) => { e.preventDefault(); setIsDragActive(false); processFiles(e.dataTransfer.files) }}
      onClick={() => fileInputRef.current?.click()}
      className={cn(
        "w-full min-h-[140px] border-2 border-dashed rounded-xl p-6 flex flex-col items-center justify-center text-center cursor-pointer select-none group focus-visible:border-border-hover transition-all duration-150 outline-none",
        isDragActive 
          ? "border-accent bg-surface-card" 
          : "border-stroke bg-surface-card hover:border-border-hover",
        className
      )}
    >
      <input 
        type="file" 
        ref={fileInputRef} 
        onChange={(e) => processFiles(e.target.files)} 
        className="hidden" 
        multiple 
      />
      
      <div className="flex flex-col items-center justify-center flex-1 w-full pointer-events-none">
        <UploadCloud className="h-6 w-6 text-txt-muted group-hover:text-txt-primary mb-3 transition-colors duration-150 shrink-0" />
        <p className="text-sm font-semibold text-txt-primary leading-none">
          {promptMessage} <span className="text-accent group-hover:underline">browse locally</span>
        </p>
        {helperMessage && (
          <p className="mt-1.5 text-xs text-txt-muted font-normal tracking-wide">
            {helperMessage}
          </p>
        )}
      </div>

      {errorMessage && (
        <div 
          role="alert"
          className="mt-4 flex items-center gap-2 text-xs font-semibold text-[var(--status-error)] bg-badge-error-bg border border-[var(--status-error-line)] px-3 py-2 rounded-lg animate-fade-in shrink-0 select-all"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-[var(--status-error-icon)]" />
          <span>{errorMessage}</span>
        </div>
      )}
    </button>
  )
}
