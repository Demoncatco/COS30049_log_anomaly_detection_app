import React, { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { cn } from '../../lib/utils'

interface CodeBlockProps {
  /** Programmatic code snippet text block string array */
  code: string
  /** Syntax indicator string displayed in the header strip (e.g. "python", "tsx") */
  language?: string
  /** Structural class extension hooks for broad external grid adjustments */
  className?: string
}

/**
 * Processes a line of code and breaks it down into semantic token blocks.
 * Uses centralized utility styles to adapt smoothly when light or dark mode toggles.
 */
function tokenizeAndColorLine(line: string): React.ReactNode[] {
  if (!line) return [<span key="empty">&nbsp;</span>]

  // Centralized capture group rules (Comments, Strings, Tags, Attributes, Keywords)
  const pattern = /(\/\/.*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|<\/?[a-zA-Z0-9_-]+|\/?>|\b[a-zA-Z0-9_-]+(?==)|\b(?:import|from|export|default|function|return|const|let|var|if|else|def|class)\b)/g

  const parts = line.split(pattern)

  return parts.map((part, idx) => {
    // 1. Comments (Line and block parameters)
    if (part.startsWith('//') || part.startsWith('/*')) {
      return <span key={idx} className="text-txt-muted/80 italic font-normal">{part}</span>
    }
    // 2. String Literals
    if (/^["'`]/.test(part) && /["'`]$/.test(part)) {
      return <span key={idx} className="text-[var(--status-warning)] font-medium">{part}</span>
    }
    // 3. React JSX / HTML Tag Primitives
    if (part.startsWith('<') || part.endsWith('>')) {
      return <span key={idx} className="text-accent font-semibold">{part}</span>
    }
    // 4. HTML Attributes and Component Props
    if (line.includes(`${part}=`) && !part.includes(' ') && !part.includes('<')) {
      return <span key={idx} className="text-[var(--status-error-line)]">{part}</span>
    }
    // 5. JavaScript / General Language Keywords
    if (/^\b(import|from|export|default|function|return|const|let|var|if|else|def|class)\b$/.test(part)) {
      return <span key={idx} className="text-[var(--status-success)] font-bold">{part}</span>
    }

    // Default un-tokenized literal text segment
    return <span key={idx}>{part}</span>
  })
}

/**
 * COMPONENT SUMMARY:
 * Safe Atomic Character Token Splitter and Syntax Highlighter.
 * Processes raw code strings cleanly using lookahead text fragments, avoiding heavy library overheads.
 */
export function CodeBlock({ code, language = 'tsx', className }: CodeBlockProps) {
  const [isCopied, setIsCopied] = useState(false)

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setIsCopied(true)
      setTimeout(() => setIsCopied(false), 2000)
    } catch (err) {
      console.error('Failed to capture code parameters into text clipboard:', err)
    }
  }

  return (
    <div 
      className={cn(
        "relative group w-full border border-stroke bg-surface rounded-xl overflow-hidden font-mono text-[11px] leading-relaxed transition-all duration-200 shadow-xs select-text",
        className
      )}
    >
      {/* Upper Control Bar Meta Strip */}
      <header className="flex items-center justify-between px-4 py-2 border-b border-stroke bg-surface-card select-none">
        <span className="text-[10px] uppercase font-bold tracking-wider text-txt-muted font-sans">
          {language}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 px-2 py-1 bg-surface border border-stroke text-txt-muted hover:text-txt-primary hover:border-stroke-hover rounded-md text-[10px] font-semibold font-sans cursor-pointer transition-all duration-150 active:scale-95 focus-visible:outline-2 focus-visible:outline-accent"
        >
          {isCopied ? (
            <>
              <Check className="h-3 w-3 text-[var(--status-success)] shrink-0" />
              <span className="text-[var(--status-success)] font-sans">Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3 shrink-0" />
              <span className="font-sans">Copy</span>
            </>
          )}
        </button>
      </header>

      {/* Main Code View Area */}
      <div className="p-4 overflow-x-auto w-full bg-surface-card/20 scrollbar-thin">
        <pre className="whitespace-pre overflow-x-auto text-txt-primary select-all flex flex-col font-mono">
          <code>
            {code.trim().split('\n').map((line, idx) => (
              <span key={idx} className="block min-h-[1.25rem] break-all md:break-normal">
                {tokenizeAndColorLine(line)}
              </span>
            ))}
          </code>
        </pre>
      </div>
    </div>
  )
}
