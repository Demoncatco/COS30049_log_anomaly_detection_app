// DEPRECIATED EXAMPLE FILE
// TODO: Update to include correct Sidebar implementation, examples, and advice
// TODO: Implement a switch inside main.tsx to allow easy launching of this example

import { useState, useEffect } from 'react'
import { Layers, Layout, Sliders, Tags, Activity, Terminal, Code, Cpu, Clock, Sun, Moon } from 'lucide-react'
import { useTheme } from './hooks/useTheme'

// Layout structural component core imports
import { AppLayout } from './components/layout/AppLayout'
import { Sidebar } from './components/layout/Sidebar'
import { PersistentTabs } from './components/layout/PersistentTabs'
import { TabPanel } from './components/layout/TabPanel'

// Atomic UI component feature imports
import { SearchBar, DropdownMenu, Dropzone, Modal, Button, Badge, ProgressBar, TaskQueue, TaskRow, ClickableCard, AlertCard, MetricCard, DetailTable, CodeBlock } from './components/ui'

// Define a type for clean hardware state tracking
interface HardwareState {
  connected: boolean;
  variant: 'neutral' | 'success' | 'error';
  text: string;
}

export default function ComponentsShowcase() {
  const { theme, toggleTheme } = useTheme()
  const [activeTab, setActiveTab] = useState('overview')

  // Interactive component state trackers
  const [searchVal, setSearchVal] = useState('')
  const [modelVal, setModelVal] = useState('llama3')
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [progressVal, setProgressVal] = useState(45)

  // Hardware status state mapped to badge properties
  const [hwStatus, setHwStatus] = useState<HardwareState>({
    connected: false,
    variant: 'neutral',
    text: "Connecting..."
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
          text: `Online • ${data.ram_gb}GB RAM • ${data.cores} Cores`
        });
      })
      .catch((err) => {
        setHwStatus({
          connected: false,
          variant: 'error',
          text: `Offline (${err.message})`
        });
      });
  }, []);

  // Progress bar interval
  useEffect(() => {
    const interval = setInterval(() => {
      setProgressVal((prev) => (prev >= 100 ? 0 : prev + 5))
    }, 1500)
    return () => clearInterval(interval)
  }, [])

  const menuTabs = [
    { id: 'overview', label: '1. Architecture Overview', icon: Layers },
    { id: 'layout', label: '2. App Shell Recipe', icon: Layout },
    { id: 'controls', label: '3. Settings Page Recipe', icon: Sliders },
    { id: 'indicators', label: '4. Status Panel Recipe', icon: Tags },
    { id: 'pipelines', label: '5. Compute View Recipe', icon: Activity }
  ]

  return (
    <AppLayout 
      topBar={
        <div className="flex items-center gap-3 w-full select-none">
          <Terminal className="h-4 w-4 text-emerald-400" />
          <span className="font-semibold tracking-tight text-xs uppercase text-txt-primary">Reusable Component Showcase</span>

          <div className="ml-4">
            <Badge variant={hwStatus.variant} isAlert={hwStatus.connected}>
              {hwStatus.text}
            </Badge>
          </div>

          <div className="ml-auto flex items-center gap-3">
            <Button variant="secondary" onClick={toggleTheme} className="border-stroke">
              {theme === 'dark' ? <Sun className="h-3.5 w-3.5 text-amber-400 shrink-0" /> : <Moon className="h-3.5 w-3.5 text-indigo-500 shrink-0" />}
              <span className="text-[11px] font-semibold tracking-wide uppercase">
                {theme === 'dark' ? 'Light Canvas' : 'Dark Canvas'}
              </span>
            </Button>
            <span className="hidden sm:inline-block text-[10px] tracking-wider uppercase bg-surface-card border border-stroke text-txt-muted font-bold px-2.5 py-1 rounded-md font-mono">
              Anomalous V0.0.1
            </span>
          </div>
        </div>
      } 
    >
      <div className="flex-1 flex flex-col h-full overflow-hidden w-full bg-surface text-txt-primary">
        <Sidebar tabs={menuTabs} activeTabId={activeTab} onChange={setActiveTab} />

        <PersistentTabs
          activeTabId={activeTab}
          tabs={[
            {
              id: 'overview',
              content: (
                <TabPanel>
                  <div className="space-y-2">
                    <h2 className="text-xl font-bold tracking-tight text-txt-primary">Application Panel Composition</h2>
                    <p className="text-txt-muted text-sm max-w-3xl leading-relaxed">
                      Do not treat this component repository as a list of independent buttons. Real feature modules inside this project (like chat areas, configuration tabs) are entirely self-contained views built by nesting structural primitives. Toggle through these tab playbooks to explore real page assembly code blocks.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
                    <div className="p-5 border border-stroke bg-surface-card rounded-xl space-y-1.5">
                      <div className="text-[10px] font-bold text-emerald-400 uppercase tracking-widest">1. Scroll Isolation</div>
                      <p className="text-xs text-txt-muted leading-relaxed">Every new application page must open with a single <code>&lt;TabPanel&gt;</code> container. This locks vertical scrolling safely inside that explicit workspace.</p>
                    </div>
                    <div className="p-5 border border-stroke bg-surface-card rounded-xl space-y-1.5">
                      <div className="text-[10px] font-bold text-emerald-400 uppercase tracking-widest">2. Viewport Agnostics</div>
                      <p className="text-xs text-txt-muted leading-relaxed">Use mobile-first breakpoint definitions (<code>grid-cols-1 lg:grid-cols-3</code>) to allow layout blocks to stack cleanly on portable displays.</p>
                    </div>
                    <div className="p-5 border border-stroke bg-surface-card rounded-xl space-y-1.5">
                      <div className="text-[10px] font-bold text-emerald-400 uppercase tracking-widest">3. Connection Stability</div>
                      <p className="text-xs text-txt-muted leading-relaxed">When adding tabs or multi-step views, use <code>&lt;PersistentTabs&gt;</code> to shift visibility via styling toggles instead of unmounting the DOM.</p>
                    </div>
                  </div>
                </TabPanel>
              )
            },
            {
              id: 'layout',
              content: (
                <TabPanel>
                  <DocTitle title="Shell Layout Template" description="How to bind global layouts, headers, and navigation workflows cleanly inside the root file." />
                  <ShowcaseContainer title="AppLayout Core Calibration Model">
                    <div className="bg-surface border border-stroke h-28 rounded-lg overflow-hidden flex flex-col font-mono text-[11px] text-txt-muted">
                      <div className="h-8 bg-surface-card border-b border-stroke flex items-center px-4 select-none">Top Bar Context Area Injection [bg-surface-card]</div>
                      <div className="flex-1 flex items-center justify-center select-none text-center bg-surface">Fluid Child Workspace Component [bg-surface]</div>
                    </div>
                  </ShowcaseContainer>
                  
                  <FeatureExplainer 
                    name="Global Layout Shell Execution"
                    desc="AppLayout sets the un-scrollable boundary frame for the entire web browser window. Use this blueprint exclusively inside the ultimate main view file (like App.tsx) to anchor headers and separate tabs seamlessly."
                    editTips="To create an application sidebar layout, declare the custom <aside> code component immediately below the active NavMenu component inside the main layout wrapper array."
                    code={`import { AppLayout, PersistentTabs, TabPanel } from './components/layout'\nimport ChatPage from './pages/ChatPage'\nimport LogsPage from './pages/LogsPage'\n\nexport default function ApplicationMainShell() {\n  const [view, setView] = useState('chat')\n\n  return (\n    <AppLayout topBar={<GlobalHeader />}>\n      <div className="flex-1 flex flex-col h-full overflow-hidden w-full">\n        <NavMenu tabs={[{ id: 'chat', label: 'Playground' }]} activeTabId={view} onChange={setView} />\n        <PersistentTabs activeTabId={view} tabs={[\n          { id: 'chat', content: <TabPanel><ChatPage /></TabPanel> },\n          { id: 'logs', content: <TabPanel><LogsPage /></TabPanel> }\n        ]} />\n      </div>\n    </AppLayout>\n  )\n}`}
                  />
                </TabPanel>
              )
            },
            {
              id: 'controls',
              content: (
                <TabPanel>
                  <DocTitle title="Settings Page Template" description="Assembling clean, accessible input fields, search filters, and uploader nodes into options configuration pages." />
                  <ShowcaseContainer title="Settings Input Columns Preview">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start w-full">
                      <div className="space-y-4">
                        <div className="flex flex-col gap-1.5 items-start w-full">
                          <span className="text-[11px] font-mono text-txt-muted uppercase">Model Parameter Selection</span>
                          <DropdownMenu options={[{ value: 'llama3', label: 'Meta Llama 3.1 (8B)' }, { value: 'qwen', label: 'Qwen 2.5 Coder' }]} selectedValue={modelVal} onChange={setModelVal} />
                        </div>
                        <div className="flex flex-col gap-1.5 items-start w-full">
                          <span className="text-[11px] font-mono text-txt-muted uppercase">Filter Target Context Keys</span>
                          <SearchBar value={searchVal} onChange={setSearchVal} placeholder="Search hyper-parameters..." />
                        </div>
                      </div>
                      <div className="flex flex-col gap-1.5 items-start w-full h-full">
                        <span className="text-[11px] font-mono text-txt-muted uppercase">Context Knowledge Ingestion Target (RAG)</span>
                        <Dropzone onFilesAccepted={(files) => alert(`Loaded ${files.length} items.`)} acceptedMimeTypes={['text/plain']} />
                      </div>
                    </div>
                  </ShowcaseContainer>
                  
                  <FeatureExplainer 
                    name="Input Forms"
                    desc="This template demonstrates how to align multi-row selectors, absolute filter fields, and drag-and-drop ingestion areas inside configuration screens without breaking responsive grid breakpoints."
                    editTips="When nesting input labels above the primitives, always group them inside an explicit 'flex flex-col gap-1.5 items-start' container div to prevent horizontal elements from colliding."
                    code={`import { TabPanel } from '../components/layout/TabPanel'\nimport { SearchBar, DropdownMenu, Dropzone } from '../components/ui'\n\nexport default function ModelSettingsPage() {\n  return (\n    <TabPanel className="space-y-6">\n      <div className="border-b border-stroke pb-3">\n        <h3 className="text-sm font-bold text-txt-primary">Inference Engine Configurations</h3>\n      </div>\n      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">\n        <div className="flex flex-col gap-1.5">\n          <span className="text-xs text-txt-muted">Select Baseline LLM</span>\n          <DropdownMenu options={models} selectedValue={active} onChange={setActive} />\n        </div>\n        <Dropzone onFilesAccepted={(f) => handleUpload(f)} />\n      </div>\n    </TabPanel>\n  )\n}`}
                  />
                </TabPanel>
              )
            },
            {
              id: 'indicators',
              content: (
                <TabPanel>
                  <DocTitle title="Analytics Dashboard Template" description="Structuring oversized numbers, task-blocking models, status badges, and hardware meters." />
                  <ShowcaseContainer title="Metrics Metrology Grid Alignment Preview">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 bg-surface-card p-5 border border-stroke rounded-xl w-full items-start">
                      <div className="flex flex-col gap-2 w-full">
                        <span className="block text-[10px] font-mono text-txt-muted uppercase tracking-wider whitespace-nowrap">Modal Prompt</span>
                        <div className="h-9 w-full flex items-center">
                          <Button variant="secondary" onClick={() => setIsModalOpen(true)} className="w-full">Launch Confirmation</Button>
                        </div>
                      </div>
                      <div className="flex flex-col gap-2 w-full">
                        <span className="block text-[10px] font-mono text-txt-muted uppercase tracking-wider whitespace-nowrap">Button Variants</span>
                        <div className="flex items-center gap-2 w-full h-9">
                          <Button variant="primary" isLoading={isLoading} onClick={() => { setIsLoading(true); setTimeout(() => setIsLoading(false), 2000) }} className="flex-1">Primary Task</Button>
                          <Button variant="destructive" className="flex-1">Purge Cache</Button>
                        </div>
                      </div>
                      <div className="flex flex-col gap-2 w-full">
                        <span className="block text-[10px] font-mono text-txt-muted uppercase tracking-wider whitespace-nowrap">Status Pill Badges</span>
                        <div className="flex items-center gap-2 h-9 w-full overflow-x-auto no-scrollbar">
                          <Badge variant="success" isAlert>Inference Engine Up</Badge>
                          <Badge variant="warning" isAlert>Context Limit</Badge>
                        </div>
                      </div>
                      <div className="flex flex-col gap-2 w-full">
                        <div className="text-[10px] font-mono text-txt-muted flex justify-between w-full uppercase tracking-wider whitespace-nowrap">
                          <span>Linear ProgressBar</span>
                          <span className="font-bold text-txt-primary font-mono">{progressVal}%</span>
                        </div>
                        <div className="h-9 w-full flex items-center">
                          <ProgressBar progress={progressVal} />
                        </div>
                      </div>
                    </div>
                  </ShowcaseContainer>
                  
                  <FeatureExplainer 
                    name="Metrology Indicators & Operational Tasks"
                    desc="This assembly recipe links telemetry indicators and buttons on a clean horizontal grid layout. It demonstrates how to lock heights uniformly (\`h-9\`) across interactive elements to prevent layout shifting."
                    editTips="To let full-screen tasks alert or verify execution paths safely, declare the blocking <Modal> wrapper at the absolute base of the page component, isolated from standard view arrays."
                    code={`import { TabPanel } from '../components/layout/TabPanel'\nimport { Button, Badge, ProgressBar } from '../components/ui'\n\nexport default function NodeStatusDashboard() {\n  return (\n    <TabPanel className="space-y-6">\n      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center bg-surface-card p-4 rounded-xl border border-stroke">\n        <Badge variant="success" isAlert>System Balanced</Badge>\n        <ProgressBar progress={45} />\n        <Button variant="primary" onClick={initReset}>Initialize Purge</Button>\n      </div>\n    </TabPanel>\n  )\n}`}
                  />
                </TabPanel>
              )
            },
            {
              id: 'pipelines',
              content: (
                <TabPanel>
                  <DocTitle title="Logging Pipeline Template" description="Arranging asymmetric master-detail columns to monitor threads, diagnostic traces, and system specifications." />
                  <ShowcaseContainer title="Sequential Processing Overview">
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start w-full">
                      <div className="grid grid-cols-1 gap-4 lg:col-span-2">
                        <span className="block text-[11px] font-mono text-txt-muted uppercase">TaskQueue Pipeline Framework</span>
                        <TaskQueue count={2} maxHeightClass="max-h-[160px]">
                          <TaskRow title="Token Generation Task: Sequence #48291" subtitle="Processing layer 24 text vectors" variant="active" statusIndicator={<Cpu className="h-3 w-3 text-emerald-400 animate-pulse" />} />
                          <TaskRow title="RAG Model Quantization Embeddings" subtitle="Staged in thread sequence queue" statusIndicator={<Clock className="h-3 w-3 text-txt-muted" />} />
                        </TaskQueue>
                        <div className="space-y-1.5">
                          <span className="block text-[11px] font-mono text-txt-muted uppercase">ClickableCard Detail Target</span>
                          <ClickableCard onClick={() => alert('Card navigation path checked.')}>
                            <div className="text-xs font-semibold text-txt-primary">Expand Inference Hardware Parameter Logs</div>
                            <div className="text-[10px] text-txt-muted mt-0.5">Drill down directly into core CUDA core matrix allocation indices.</div>
                          </ClickableCard>
                        </div>
                      </div>
                      <div className="space-y-4">
                        <div className="space-y-1.5">
                          <span className="block text-[11px] font-mono text-txt-muted uppercase">AlertCard Notification Stack</span>
                          <AlertCard variant="error" technicalLog="CUDA_OUT_OF_MEMORY\n  -> Failed allocation at address 0x7f391b">
                            Server out of VRAM headroom during context execution layer.
                          </AlertCard>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <MetricCard label="Stream Speed" value="48.5 T/s" subtext="Token evaluation rate" />
                          <MetricCard label="VRAM Usage" value="6.82 GB" subtext="Allocated space index" />
                        </div>
                      </div>
                    </div>
                    <div className="space-y-2 mt-2">
                      <span className="block text-[11px] font-mono text-txt-muted uppercase">DetailTable Layout Matrix</span>
                      <DetailTable data={[
                        { key: "Target Model Tensors ID", value: "meta-llama-3.1-8b-instruct-q4_k_m.gguf" },
                        { key: "Backend Port Allocation", value: "http://127.0.0" },
                        { key: "System Check Validation", value: <Badge variant="success">Verified Node Integrity</Badge> }
                      ]} />
                    </div>
                  </ShowcaseContainer>
                  
                  <FeatureExplainer 
                    name="Pipeline Diagnostic Tables"
                    desc="TaskQueue arranges multi-row asynchronous jobs vertically. TaskRow displays tracking metadata for specific background items. ClickableCard captures navigation focus requests. AlertCard handles left-accented system diagnostics. MetricCard uses large font scaling for high-priority numbers. DetailTable aligns keys and values safely into text grids."
                    editTips="To alternate custom background fills on scheduled processing item tracks, modify the layout properties assigned under the variant switch matching the parameters inside TaskRow.tsx."
                    code={`import { TaskQueue, TaskRow, MetricCard, DetailTable } from './components/ui'\n\nexport default function PipelineMonitor() {\n  return (\n    <div className="space-y-6">\n      <MetricCard label="Active Tensor Operations" value="12 Active" subtext="CUDA Core Load" />\n      <TaskQueue count={1}>\n        <TaskRow title="GGUF Ingestion Model" subtitle="Layer mapping stage..." variant="active" />\n      </TaskQueue>\n      <DetailTable data={[{ key: "Thread Allocator Code", value: "0x7F29B" }]} />\n    </div>\n  )\n}`}
                  />
                </TabPanel>
              )
            }
          ]}
        />
      </div>

      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title="System Quant Quantization Execution Confirmation">
        <div className="space-y-4 text-xs">
          <p className="text-txt-muted leading-relaxed">Are you sure you want to initialize 4-bit weight conversion over the selected tensor array model? This process targets local system resources heavily and temporarily locks open generation sockets.</p>
          <div className="flex justify-end gap-2 pt-2 border-t border-stroke">
            <Button variant="secondary" onClick={() => setIsModalOpen(false)}>Abort Task</Button>
            <Button variant="primary" onClick={() => setIsModalOpen(false)}>Initialize Weights</Button>
          </div>
        </div>
      </Modal>
    </AppLayout>
  )
}

/* --- REUSABLE PLAYGROUND MACROS --- */

interface FeatureExplainerProps {
  name: string
  desc: string
  editTips: string
  code: string
}

function FeatureExplainer({ name, desc, editTips, code }: FeatureExplainerProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-px bg-stroke border border-stroke rounded-xl overflow-hidden mt-2">
      {/* Structural Code Execution Area */}
      <div className="bg-surface p-2 w-full flex items-center justify-center">
        <CodeBlock code={code} language="Production Integration Fragment" />
      </div>
      
      {/* Team Implementation Instructions Area */}
      <div className="p-5 flex flex-col justify-center bg-surface-card space-y-4 select-none">
        <div className="space-y-1">
          <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-widest block">Feature Capability: {name}</span>
          <p className="text-xs text-txt-primary leading-relaxed">{desc}</p>
        </div>
        <div className="space-y-1 border-t border-stroke/60 pt-3">
          <span className="text-[10px] font-bold text-txt-muted uppercase tracking-widest block">COMPONENT SUMMARY: Component Customization Guideline</span>
          <p className="text-xs text-txt-muted leading-relaxed font-sans">{editTips}</p>
        </div>
      </div>
    </div>
  )
}

function DocTitle({ title, description }: { title: string; description: string }) {
  return (
    <div className="border-b border-stroke pb-3 select-none">
      <h3 className="text-sm font-bold text-txt-primary tracking-tight">{title}</h3>
      <p className="text-[11px] text-txt-muted mt-0.5">{description}</p>
    </div>
  )
}

function ShowcaseContainer({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="p-5 bg-surface-card border border-stroke rounded-xl space-y-3">
      <div className="text-[10px] font-bold text-txt-muted uppercase tracking-widest flex items-center gap-1.5 select-none">
        <Code className="h-3 w-3" /> Sandbox Render • {title}
      </div>
      {children}
    </div>
  )
}
