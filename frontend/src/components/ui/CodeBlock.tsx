import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { cn } from '../../lib/utils'

interface CodeBlockProps {
  code: string
  language?: string
  className?: string
}

/**
 * COMPONENT SUMMARY:
 * Safe Atomic Token Splitter Pattern.
 * We bypass custom HTML entity replacements entirely. By handling raw syntax strings 
 * through lookahead captures, React natively manages secure bracket character escaping 
 * without printing literal entity strings like '&lt;' or '&gt;' on the canvas.
 */
function tokenizeAndColorLine(line: string): React.ReactNode[] {
  if (!line) return [<span key="empty">&nbsp;</span>]

  // 🎨 Structural Capture Group Patterns (Comments, Strings, Tags, Hooks, Keywords)
  const pattern = /(\/\/.*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|<\/?[a-zA-Z0-9_-]+|\/?>|\b[a-zA-Z0-9_-]+(?==)|\b(?:import|from|export|default|function|return|const|let|var|if|else|def|class)\b)/g

  // Split raw source text smoothly into safe sub-arrays
  const parts = line.split(pattern)

  return parts.map((part, idx) => {
    // 1. Structural Source Comments
    if (part.startsWith('//') || part.startsWith('/*')) {
      return <span key={idx} className="text-zinc-500/80 italic font-normal">{part}</span>
    }
    // 2. Closed String Content Literals
    if (/^["'`]/.test(part) && /["'`]\$/.test(part)) {
      return <span key={idx} className="text-amber-600 dark:text-amber-400 font-medium">{part}</span>
    }
    // 3. React JSX Core Tag Primitives
    if (part.startsWith('<') || part.endsWith('>')) {
      return <span key={idx} className="text-blue-600 dark:text-blue-400 font-semibold">{part}</span>
    }
    // 4. Component Hooks & Layout Assignments
    if (line.includes(`${part}=`) && !part.includes(' ') && !part.includes('<')) {
      return <span key={idx} className="text-purple-600 dark:text-purple-400">{part}</span>
    }
    // 5. JavaScript & Framework Language Keywords
    if (/^\b(import|from|export|default|function|return|const|let|var|if|else|def|class)\b\$/.test(part)) {
      return <span key={idx} className="text-emerald-600 dark:text-emerald-400 font-bold">{part}</span>
    }

    // Default pristine un-tokenized source segment text
    return <span key={idx}>{part}</span>
  })
}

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
    <div className={cn(
      "relative group w-full border border-stroke bg-surface rounded-xl overflow-hidden font-mono text-[11px] leading-relaxed transition-all shadow-sm select-text",
      className
    )}>
      {/* Upper Control Bar Meta Strip */}
      <header className="flex items-center justify-between px-4 py-2 border-b border-stroke bg-surface-card select-none">
        <span className="text-[10px] uppercase font-bold tracking-wider text-txt-muted font-sans">
          {language}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 px-2 py-1 bg-surface border border-stroke text-txt-muted hover:text-txt-primary hover:border-stroke-hover rounded-md text-[10px] font-medium font-sans cursor-pointer transition active:scale-[0.97]"
        >
          {isCopied ? (
            <>
              <Check className="h-3 w-3 text-emerald-500 shrink-0" />
              <span className="text-emerald-500 font-sans">Copied</span>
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
      <div className="p-4 overflow-x-auto w-full no-scrollbar bg-surface/40">
        <pre className="whitespace-pre overflow-x-auto text-txt-primary select-all flex flex-col font-mono">
          <code>
            {code.trim().split('\n').map((line, idx) => (
              <span key={idx} className="block min-h-[1.25rem] break-all md:break-normal">
                {/* SAFE VALUE PROCESSING: Handing off raw segments natively to child trees */}
                {tokenizeAndColorLine(line)}
              </span>
            ))}
          </code>
        </pre>
      </div>
    </div>
  )
}
