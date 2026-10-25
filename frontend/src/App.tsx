import { useState } from 'react'
import { Terminal, Send, Cpu, Sliders } from 'lucide-react'
import './App.css'

export default function App() {
  const [input, setInput] = useState('')

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-zinc-950 font-sans text-zinc-100">
      {/* Sidebar - Model Controls & History */}
      <aside className="w-80 border-r border-zinc-900 bg-zinc-900/40 p-4 flex flex-col justify-between">
        <div className="space-y-6">
          <div className="flex items-center gap-2 px-2 py-1.5">
            <Cpu className="h-5 w-5 text-emerald-500" />
            <span className="font-semibold tracking-tight text-zinc-200">LocalAI Node</span>
          </div>
          <div className="space-y-1">
            <div className="text-xs font-medium text-zinc-500 uppercase tracking-wider px-2 mb-2">Backend Connection</div>
            <div className="flex items-center gap-2 rounded-lg bg-zinc-900 px-3 py-2 border border-zinc-800 text-sm">
              <div className="h-2 w-2 rounded-full bg-emerald-500" />
              <span>FastAPI (Port 8000)</span>
            </div>
          </div>
        </div>

        <div className="border-t border-zinc-900 pt-4 flex items-center justify-between text-xs text-zinc-500">
          <span>v0.1.0-alpha</span>
          <button className="flex items-center gap-1 hover:text-zinc-300 transition">
            <Sliders className="h-3 w-3" /> Config
          </button>
        </div>
      </aside>

      {/* Main Workspace - Chat Playground */}
      <main className="flex-1 flex flex-col justify-between bg-zinc-950">
        {/* Header */}
        <header className="h-14 border-b border-zinc-900 flex items-center px-6 justify-between bg-zinc-950/50 backdrop-blur">
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-zinc-400" />
            <h1 className="text-sm font-medium text-zinc-300">Playground</h1>
          </div>
        </header>

        {/* Message Thread Container */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4 max-w-3xl w-full mx-auto flex flex-col justify-center items-center text-center">
          <div className="space-y-2">
            <p className="text-zinc-400 font-medium">Ready for execution.</p>
            <p className="text-xs text-zinc-600 max-w-md">
              The UI is synchronized with React 19 and Tailwind v4. Next up, we will implement modular streaming services and state management hooks.
            </p>
          </div>
        </div>

        {/* Input Dock */}
        <div className="p-6 bg-gradient-to-t from-zinc-950 via-zinc-950 to-transparent">
          <div className="max-w-3xl mx-auto border border-zinc-800 focus-within:border-zinc-700 bg-zinc-900/50 rounded-xl transition duration-150 shadow-2xl backdrop-blur-xl">
            <form onSubmit={(e) => e.preventDefault()} className="flex items-end p-3 gap-2">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask the local model..."
                className="flex-1 max-h-40 min-h-[44px] bg-transparent border-0 p-2 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-0 resize-none"
                rows={1}
              />
              <button 
                type="submit"
                className="p-2.5 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-900 transition flex items-center justify-center disabled:opacity-50"
                disabled={!input.trim()}
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      </main>
    </div>
  )
}
