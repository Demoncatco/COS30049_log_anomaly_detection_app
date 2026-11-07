import React, { useState, useRef } from 'react'
import { UploadCloud, AlertCircle, Share } from 'lucide-react'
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
  /** 'prominent' is the large Figma-style box (big bold prompt, thin dotted border). Defaults to 'default'. */
  variant?: 'default' | 'prominent'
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
  className,
  variant = 'default'
}: DropzoneProps) {
  const isProminent = variant === 'prominent'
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
        // Same wording as the Closure Plan test scenario for unsupported files
        setErrorMessage(`This file type is not supported: ${file.name}`)
        return
      }
      if (file.size > maxSizeInBytes) {
        const sizeMb = (maxSizeInBytes / (1024 * 1024)).toFixed(0)
        setErrorMessage(`This file is too large. The limit is ${sizeMb}MB.`)
        return
      }
      validFiles.push(file)
    }
    if (validFiles.length > 0) onFilesAccepted(validFiles)
    // Clear the picker so choosing the same file again still works
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  return (
    <button
      type="button"
      onDragOver={(e) => { e.preventDefault(); setIsDragActive(true) }}
      onDragLeave={() => setIsDragActive(false)}
      onDrop={(e) => { e.preventDefault(); setIsDragActive(false); processFiles(e.dataTransfer.files) }}
      onClick={() => fileInputRef.current?.click()}
      className={cn(
        "w-full flex flex-col items-center justify-center text-center cursor-pointer select-none group transition-all duration-150",
        isProminent
          ? "min-h-[110px] border border-dotted rounded-[14px] px-6 py-4 bg-transparent"
          : "min-h-[140px] border-2 border-dashed rounded-xl p-6 bg-surface-card",
        isDragActive 
          ? "border-accent bg-surface-card" 
          : "border-stroke hover:border-stroke-hover hover:bg-surface-card/50",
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
      
      {isProminent ? (
        // Figma style: share icon next to a large bold prompt, small hint underneath
        <div className="flex flex-col items-center justify-center flex-1 w-full pointer-events-none">
          <div className="flex items-center justify-center gap-8">
            <Share className="h-10 w-10 shrink-0 text-txt-primary" strokeWidth={1.5} aria-hidden="true" />
            <span className="text-[36px] font-bold leading-tight text-txt-primary">
              {isDragActive ? 'Drop to upload' : promptMessage}
            </span>
          </div>
          {helperMessage && (
            <p className="mt-1 text-[18px] text-txt-muted">{helperMessage}</p>
          )}
        </div>
      ) : (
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
      )}

      {errorMessage && (
        <div 
          role="alert"
          className={cn(
            "mt-4 flex items-center gap-2 font-semibold text-[var(--status-error)] bg-[var(--status-error-bg)] border border-[var(--status-error-line)] px-3 py-2 rounded-lg animate-fade-in shrink-0",
            isProminent ? "text-[16px]" : "text-xs"
          )}
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-[var(--status-error-icon)]" />
          <span>{errorMessage}</span>
        </div>
      )}
    </button>
  )
}
