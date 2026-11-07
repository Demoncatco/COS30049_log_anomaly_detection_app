import React from 'react'
import ReactMarkdown from 'react-markdown'
import { cn } from '../../lib/utils'
import { CodeBlock } from './CodeBlock'

interface MarkdownViewerProps {
  /** Raw markdown content payload string received from long-running text streaming loops */
  content: string
  /** Optional style override hooks for custom container width properties */
  className?: string
  /** Option to strip the outer container border wrapper for embedded sub-layouts */
  variant?: 'default' | 'embedded'
}

/**
 * COMPONENT SUMMARY:
 * Localized semantic markdown parsing layer optimized for streaming backend response logs.
 * Maps formatting primitives safely onto centralized design tokens to insulate horizontal layouts.
 */
export function MarkdownViewer({ content, className, variant = 'default' }: MarkdownViewerProps) {
  return (
    <div
      className={cn(
        "w-full text-sm leading-relaxed text-txt-primary animate-fade-in select-text",
        variant === 'default' && "border border-stroke bg-surface-card rounded-xl p-5 shadow-xs",
        className
      )}
    >
      <ReactMarkdown
        components={{
          // Intercept raw program pre-formatted code containers cleanly
          pre: ({ children }) => <div className="my-4 w-full overflow-hidden rounded-lg">{children}</div>,
          
          // Route formatting blocks into the registry's native lookahead character parser
          code: ({ className: codeClassName, children, ...props }) => {
            const codeString = String(children).replace(/\n$/, '')
            const match = /language-(\w+)/.exec(codeClassName || '')
            
            if (match) {
              return (
                <CodeBlock
                  code={codeString}
                  language={match[1]}
                />
              )
            }
            
            // Standard inline short-character token fallback styling
            return (
              <code
                className="rounded bg-surface border border-stroke px-1.5 py-0.5 font-mono text-[13px] font-semibold text-txt-primary"
                {...props}
              >
                {children}
              </code>
            )
          },
          
          // Structural typographic normalization blocks mapped against standard design system tokens
          p: ({ children }) => <p className="mb-4 last:mb-0 text-txt-primary text-sm font-normal tracking-wide leading-relaxed">{children}</p>,
          
          strong: ({ children }) => <strong className="font-bold text-txt-primary tracking-tight">{children}</strong>,
          
          ul: ({ children }) => <ul className="my-3 list-disc space-y-2 pl-6 text-txt-primary">{children}</ul>,
          
          ol: ({ children }) => <ol className="my-3 list-decimal space-y-2 pl-6 text-txt-primary">{children}</ol>,
          
          li: ({ children }) => <li className="text-sm font-normal text-txt-primary marker:text-txt-muted">{children}</li>,
          
          blockquote: ({ children }) => (
            <blockquote className="my-4 border-l-4 border-stroke bg-surface-card/40 px-4 py-2.5 text-txt-muted italic rounded-r-md">
              {children}
            </blockquote>
          ),
          
          h1: ({ children }) => <h1 className="mt-6 mb-3 text-xl font-bold text-txt-primary tracking-tight border-b border-stroke pb-1.5 first:mt-0">{children}</h1>,
          h2: ({ children }) => <h2 className="mt-5 mb-2.5 text-lg font-bold text-txt-primary tracking-tight first:mt-0">{children}</h2>,
          h3: ({ children }) => <h3 className="mt-4 mb-2 text-base font-semibold text-txt-primary tracking-tight first:mt-0">{children}</h3>,
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  )
}
