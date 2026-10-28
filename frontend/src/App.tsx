import { useEffect, useState, useRef } from 'react'
import ReactMarkdown from 'react-markdown';
import { Terminal, Send, Cpu, Sliders, Bot, Sparkles, Layers, Activity, Code } from 'lucide-react'

// Layout component imports
import { AppLayout } from './components/layout/AppLayout'
import { TabPanel } from './components/layout/TabPanel'
import { NavMenu } from './components/layout/NavMenu'
import { PersistentTabs } from './components/layout/PersistentTabs'

// Atomic UI component imports
import { Badge, Button, TaskQueue, TaskRow, MetricCard, AlertCard, CodeBlock } from './components/ui'
import { useChatStream } from './hooks/useChatStream'
import './App.css'

interface HardwareState {
  connected: boolean;
  variant: 'neutral' | 'success' | 'error';
  text: string;
  cores: number;
  ramGb: number;
  defaults?: {
    threads: number;
    context: number;
    batch: number;
  };
}

export default function App() {
  const [activeTab, setActiveTab] = useState<string>('playground')
  const [inputVal, setInputVal] = useState<string>("")
  const messagesEndRef = useRef<HTMLDivElement>(null)
  
  // Centralize state management hooks from the custom streaming module
  const { chatHistory: messages, isLoading: isSending, sendMessage, clearHistory } = useChatStream()

  // Track the current model execution directly from the newest historical message stream
  const activeSource = messages[messages.length - 1]?.role === 'assistant' 
    ? messages[messages.length - 1]?.modelSource?.toLowerCase() 
    : null;

  const [hwStatus, setHwStatus] = useState<HardwareState>({
    connected: false,
    variant: 'neutral',
    text: "Connecting...",
    cores: 0,
    ramGb: 0
  })

  // Live backend health-check hook
  useEffect(() => {
    fetch('/api/hardware/specs')
      .then((res) => {
        if (!res.ok) throw new Error(`${res.status}`);
        return res.json();
      })
      .then((data) => {
        setHwStatus({
          connected: true,
          variant: 'success',
          text: `Online`,
          cores: data.cores,
          ramGb: data.ram_gb,
          defaults: data.defaults
        });
      })
      .catch((err) => {
        setHwStatus({
          connected: false,
          variant: 'error',
          text: `Offline (${err.message})`,
          cores: 0,
          ramGb: 0
        });
      });
  }, []);

  // Smooth scroll helper matching stream layout increments inside TabPanel
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, activeSource])

  const menuTabs = [
    { id: 'playground', label: 'Inference Playground', icon: Terminal },
    { id: 'metrics', label: 'Node Hardware Specs', icon: Layers }
  ]

  const mockPythonInitializationSnippet = `
# core/llm.py execution sample context allocation
llm_settings = LLMConfig(
    router_model_path="models/MiniCPM5-1B-Agentic-Tooluse-v3.Q4_K_M.gguf",
    parser_model_path="models/qwen2.5-coder-3b-instruct-q4_k_m.gguf",
    n_ctx=${hwStatus.defaults?.context || 4096},
    n_threads=${hwStatus.defaults?.threads || 4}
)
context = LocalModelContext(llm_settings)
  `.trim()

  return (
    <AppLayout
      topBar={
        <div className="flex items-center gap-3 w-full select-none">
          <Terminal className="h-4 w-4 text-emerald-400" />
          <span className="font-semibold tracking-tight text-xs uppercase text-zinc-200">LocalAI Node Environment</span>
          
          <div className="ml-4">
            <Badge variant={hwStatus.variant} isAlert={hwStatus.connected}>
              {hwStatus.connected ? `System Node: ${hwStatus.text}` : 'System Node: Offline'}
            </Badge>
          </div>

          <div className="ml-auto flex items-center gap-3">
            <span className="hidden sm:inline-block text-[10px] tracking-wider uppercase bg-zinc-900 border border-zinc-800 text-zinc-500 font-bold px-2.5 py-1 rounded-md font-mono">
              v0.1.0-alpha
            </span>
          </div>
        </div>
      }
    >
      {/* Sidebar Layout Layer */}
      <aside className="w-80 border-r border-zinc-900 bg-zinc-900/40 p-4 flex flex-col justify-between shrink-0">
        <div className="space-y-6">
          <div className="flex items-center gap-2 px-2 py-1.5 border-b border-zinc-900/50 pb-3">
            <Cpu className="h-5 w-5 text-emerald-500" />
            <span className="font-bold tracking-tight text-sm uppercase text-zinc-200">Orchestrator Controls</span>
          </div>
          
          <div className="space-y-2">
            <div className="text-xs font-medium text-zinc-500 uppercase tracking-wider px-2">Asymmetric Thread Pipeline</div>
            <TaskQueue count={isSending ? 2 : 0}>
              <TaskRow 
                title="MiniCPM GGUF" 
                subtitle={activeSource === 'router' ? "Streaming token reasoning paths..." : "Awaiting conditional route logic"} 
                variant={activeSource === 'router' ? 'active' : isSending ? 'default' : 'completed'}
                statusIndicator={activeSource === 'router' && <Sparkles className="h-3 w-3 text-amber-400 animate-pulse" />}
              />
              <TaskRow 
                title="Qwen Coder GGUF" 
                subtitle={activeSource === 'parser' ? "Parsing system text stream..." : "Standby translation memory"} 
                variant={activeSource === 'parser' ? 'active' : 'default'}
                statusIndicator={activeSource === 'parser' && <Activity className="h-3 w-3 text-emerald-400" />}
              />
            </TaskQueue>
          </div>
        </div>

        <div className="border-t border-zinc-900 pt-4 flex items-center justify-between text-xs text-zinc-500 font-mono">
          <span className="text-[10px] tracking-wide">HOST: 127.0.0.1:8000</span>
          <button className="flex items-center gap-1 hover:text-zinc-300 transition text-[11px]">
            <Sliders className="h-3 w-3" /> Config
          </button>
        </div>
      </aside>

      {/* Main Fluid Feature Workspace Area */}
      <div className="flex-1 flex flex-col h-full overflow-hidden w-full bg-zinc-950 text-zinc-100">
        
        {/* Extract NavMenu out of Sidebar context onto its proper global horizontal lane layout */}
        <NavMenu tabs={menuTabs} activeTabId={activeTab} onChange={setActiveTab} />
          <PersistentTabs
            activeTabId={activeTab}
            tabs={[
              {
                id: 'playground',
                content: (
                  <TabPanel className="flex flex-col h-full justify-between p-0">
                    {/* Messages Feed Workspace */}
                    <div className="flex-1 overflow-y-auto p-6 space-y-4 max-w-3xl w-full mx-auto flex flex-col">
                      {messages.length === 0 ? (
                        <div className="flex-1 flex flex-col justify-center items-center text-center space-y-2">
                          <p className="text-zinc-400 font-medium">Workspace calibrated.</p>
                          <p className="text-xs text-zinc-600 max-w-md">
                            Local LLM parameters loaded safely via AnyIO thread groups. Dispatch queries into the execution dock below to initiate log stream inspection loops.
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-5 w-full pt-4">
                          {messages.map((msg: any) => {
                            if (msg.role === 'assistant' && msg.content === "" && !isSending) return null;
                            const derivedSource = msg.modelSource?.toLowerCase();
                            
                            return (
                              <div 
                                key={msg.id} 
                                className={`flex flex-col rounded-xl p-4 text-sm border relative ${
                                  msg.role === 'user' 
                                    ? 'bg-zinc-900 border-zinc-800 text-zinc-100 max-w-[85%] ml-auto' 
                                    : msg.role === 'error'
                                    ? 'bg-rose-950/20 border-rose-900/30 text-rose-300 w-full flex flex-row gap-2 items-center'
                                    : 'bg-zinc-900/10 border-transparent text-zinc-300 w-full'
                                }`}
                              >
                                {msg.role === 'error' ? (
                                  <AlertCard variant="error" technicalLog="Generation interrupted safely.">
                                    {msg.content}
                                  </AlertCard>
                                ) : msg.role === 'user' ? (
                                  // User text stays formatted as clean raw strings
                                  <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                                ) : (
                                  // Assistant streams parse cleanly through the markdown engine
                                  <div className="prose prose-sm dark:prose-invert max-w-none font-sans leading-relaxed text-zinc-300">
                                    <ReactMarkdown
                                      components={{
                                        // Formats telemetry logs and extracted text inside stylized monospaced containers
                                        pre({ children }) {
                                          return (
                                            <pre className="bg-zinc-950/80 border border-zinc-800 p-4 rounded-lg overflow-x-auto font-mono text-xs text-zinc-400 my-3 shadow-inner select-text">
                                              {children}
                                            </pre>
                                          );
                                        },
                                        // Hardened for react-markdown v9+ (removes the deprecated "inline" property)
                                        code({ className, children, ...props }) {
                                          // Fenced code blocks always carry a language class descriptor (like language-json)
                                          const isBlockCode = !!className;

                                          return isBlockCode ? (
                                            <code className="font-mono text-xs block text-zinc-300" {...props}>
                                              {children}
                                            </code>
                                          ) : (
                                            <code className="bg-zinc-800/60 px-1.5 py-0.5 rounded text-xs font-mono text-zinc-200" {...props}>
                                              {children}
                                            </code>
                                          );
                                        },
                                        // Cleans up the padding rules for structural list objects
                                        ul({ children }) {
                                          return <ul className="list-disc pl-5 my-2 space-y-1 text-zinc-400">{children}</ul>;
                                        },
                                        ol({ children }) {
                                          return <ol className="list-decimal pl-5 my-2 space-y-1 text-zinc-400">{children}</ol>;
                                        },
                                        p({ children }) {
                                          return <p className="mb-2 last:mb-0">{children}</p>;
                                        }
                                      }}
                                    >
                                      {msg.content}
                                    </ReactMarkdown>
                                  </div>
                                )}
                              </div>
                            )
                          })}
                          
                          {isSending && !activeSource && (
                            <div className="flex items-center gap-2 text-xs font-mono text-zinc-600 pl-4 animate-pulse">
                              <Bot className="h-4 w-4 shrink-0" />
                              <span>Waking isolated GGUF model contexts...</span>
                            </div>
                          )}
                          <div ref={messagesEndRef} />
                        </div>
                      )}
                    </div>

                    {/* Input Interaction Dock */}
                    <div className="p-6 bg-gradient-to-t from-zinc-950 via-zinc-950 to-transparent shrink-0">
                      <div className="max-w-3xl mx-auto border border-zinc-800 focus-within:border-zinc-700 bg-zinc-900/50 rounded-xl transition duration-150 shadow-2xl backdrop-blur-xl">
                        <form 
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (!inputVal.trim() || isSending) return;
                            sendMessage(inputVal);
                            setInputVal(""); // Instant workspace wipe for quick UI processing
                          }} 
                          className="flex items-end p-3 gap-2"
                        >
                          <textarea
                            value={inputVal}
                            onChange={(e) => setInputVal(e.target.value)}
                            placeholder={isSending ? "Processing neural context blocks..." : "Ask the local model..."}
                            disabled={isSending}
                            className="flex-1 max-h-40 min-h-[44px] bg-transparent border-0 p-2 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-0 resize-none disabled:opacity-50"
                            rows={1}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                if (inputVal.trim() && !isSending) {
                                  sendMessage(inputVal);
                                  setInputVal("");
                                }
                              }
                            }}
                          />
                          <Button 
                            type="submit"
                            variant="primary"
                            isLoading={isSending}
                            disabled={!inputVal.trim() || isSending}
                            className="px-3 py-2.5 h-[38px] rounded-lg shrink-0"
                          >
                            {!isSending && <Send className="h-4 w-4" />}
                          </Button>
                        </form>
                      </div>
                    </div>
                  </TabPanel>
                )
              },
              {
                id: 'metrics',
                content: (
                  /* Composition playbook implementation: Always start with TabPanel */
                  <TabPanel className="space-y-6 max-w-4xl mx-auto p-6">
                    
                    {/* Summary Header Title Section */}
                    <div className="border-b border-zinc-900 pb-4">
                      <h2 className="text-base font-bold text-zinc-100">Hardware Metrology Specifications</h2>
                      <p className="text-zinc-500 text-xs mt-1">Boundaries for the asynchronous dual-model low-RAM orchestration layer.</p>
                    </div>
                    
                    {/* Mobile-first Composition Playbook Grid (1 col on mobile, 3 cols on desktop) */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start w-full">
                      
                      {/* Main Content Workspace (Takes up 2/3 layout weight) */}
                      <div className="lg:col-span-2 space-y-4">
                        <div className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-1">Active Memory Footprint Allocation</div>
                        <CodeBlock 
                          code={mockPythonInitializationSnippet} 
                          language="python" 
                        />
                      </div>
                      
                      {/* Sidebar Parameters Workspace (Takes up 1/3 layout weight) */}
                      <div className="w-full space-y-4">
                        <div className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-1">Telemetry Metrics</div>
                        
                        {/* Integrating MetricCard primitives with typographical emphasis weights */}
                        <MetricCard 
                          label="Physical Host Cores" 
                          value={hwStatus.cores || '--'} 
                          subtext="Logical core structures excluded" 
                        />
                        <MetricCard 
                          label="Virtual System RAM" 
                          value={`${hwStatus.ramGb || '--'} GB`} 
                          subtext="Virtual paging files ignored" 
                        />
                      </div>
                      
                    </div>
                  </TabPanel>
                )
              }
            ]}
          />
      </div>
    </AppLayout>
  )
}
