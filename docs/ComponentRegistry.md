# 📂 Frontend Component Registry
> Detailed breakdown of the unified frontend building blocks.

Welcome to the component architecture specification document. This registry contains **24 presentation, layout, and functional primitives** fully optimized specifically for **React 19**, **Vite 8**, and **Tailwind CSS v4** configurations. 

This UI kit communicates asynchronously with a local **FastAPI** inference backend container. It utilizes standardized, semantic layout design tokens (`bg-surface`, `border-stroke`, `text-txt-primary`) mapped via a centralized `index.css` layer to support seamless, zero-rebuild runtime switching between Light and Dark mode without causing layout shifts or interrupting long-running text streaming loops.

---

## 🏛️ Directory Structure
> How components are organized to maintain clean module boundaries.

Components are strictly separated into two distinct architectural folders depending on their macroscopic layout responsibilities:
- `src/components/layout/`: Macroscopic wrappers handling page boundaries, persistent view states, layout containment shells, and scroll isolation.
- `src/components/ui/`: Atomic elements containing layout configurations, input forms, micro-interactions, data slots, or rich text formatters.

---

## 📑 Component API Reference
> All custom components available for unified page assembly.

### 1. Structural Layout Primitives (`src/components/layout/`)

#### 1. AppLayout
- **Purpose:** The definitive browser outer viewport containment box wrapper.
- **UX Alignment:** Enforces strict window dimensions (`h-screen w-screen overflow-hidden`) to eliminate page layout shifts or mobile scroll bouncing when text pipelines parse heavy incoming inference chunks into view.
- **Properties & Constraints:**
  - `children: React.ReactNode` (Required) — The internal dashboard workspace layout, sidebar matrix, or feature panels.
  - `topBar?: React.ReactNode` (Optional) — Top navigation navbar element banner spanning full horizontal window width.
  - `className?: string` (Optional) — Custom structural configuration class extensions for macro-grid behavioral overrides.

#### 2. PersistentTabs
- **Purpose:** Background view lifecycle preservation and visibility management framework.
- **UX Alignment:** Concurrently mounts all assigned view panels in the DOM to shield active execution variables (like streaming WebSockets, SSE text pipes, half-typed forms) from unmounting cycle bugs when operators switch tabs.
- **Properties & Constraints:**
  - `tabs: { id: string; content: React.ReactNode }[]` (Required) — List array holding active, concurrent feature screens.
  - `activeTabId: string` (Required) — Controlled selection string mapping the target visibility context.
  - `className?: string` (Optional) — Custom positioning or dimension class wrappers.

#### 3. TabPanel
- **Purpose:** Isolated feature page layout panel scroller container box.
- **UX Alignment:** Implements strict independent scroll boundaries (`overflow-y-auto`) to isolate internal data views seamlessly without causing scrolling layout conflicts with sidebars or main headers.
- **Properties & Constraints:**
  - `children: React.ReactNode` (Required) — Visual feature elements assigned to the dashboard workspace view.
  - `className?: string` (Optional) — Utility overrides mapping specific micro-paddings, background layers, or boundary adjustments.
  - `isFluid?: boolean` (Optional) — Toggles the internal layout centering envelope container constraint (`max-w-6xl`) off for edge-to-edge screens.

#### 4. NavMenu
- **Purpose:** Horizontal interactive category header navigation bar.
- **UX Alignment:** Standardizes workflow selections with semantic accessibility markers (`role="tablist"`), focus highlighting, and custom context indicator loops that adapt gracefully to theme variations.
- **Properties & Constraints:**
  - `tabs: { id: string; label: string; icon?: React.ComponentType }[]` (Required) — Menu routing array layout configuration maps.
  - `activeTabId: string` (Required) — State token tracker matching the active index tab selection.
  - `onChange: (id: string) => void` (Required) — Core hook callback pipeline routing selection updates to parent state.
  - `className?: string` (Optional) — Custom structural class extension utility overrides.

#### 5. Sidebar
- **Purpose:** Persistent left-hand application menu, control center, and system status bay.
- **UX Alignment:** Houses primary navigation switches, real-time localized container processing indicators, and global accessibility configuration triggers uniformly across all pages.
- **Properties & Constraints:**
  - `activePage: PageId` (Required) — Controlled workspace string identifier determining active routing state selections.
  - `onNavigate: (page: PageId) => void` (Required) — Structural callback pipeline mapping routing changes back to parent state.
  - `agentRunning: boolean | null` (Required) — Asynchronous engine activity flag driving the visual telemetry pulse pill (remains in standby state while loading).
  - `theme: 'light' | 'dark'` (Required) — Active selection state tracking active runtime theme preferences.
  - `onToggleTheme: () => void` (Required) — Asynchronous state switch callback that flips underlying design system token palettes on the document tree.

---

### 2. Atomic Primitives (`src/components/ui/`)

#### 6. DropdownMenu
- **Purpose:** Custom option selector popover dashboard button.
- **UX Alignment:** Maps text choice option arrays smoothly into target selection buffers, implementing out-of-bounds mouse filters to collapse cleanly when clicks fall outside the box, and full keyboard arrow/hotkey support.
- **Properties & Constraints:**
  - `options: { value: string; label: string }[]` (Required) — Target database model array parameter lists.
  - `selectedValue: string` (Required) — Controlled parameters configuration context token selector.
  - `onChange: (value: string) => void` (Required) — Upstream selection dispatch action hook.
  - `labelPlaceholder?: string` (Optional) — Standby string when no token match registers.
  - `className?: string` (Optional) — Custom element layout width overrides.

#### 7. SearchBar
- **Purpose:** Real-time collection query text field filter with native search features.
- **UX Alignment:** Positions search graphics absolutely inside a search field to maintain strict minimum heights (`min-h-[38px]`) while matching adjacent control button layouts, featuring custom click-clearing text macros.
- **Properties & Constraints:**
  - `value: string` (Required) — Current filter character buffer context token string.
  - `onChange: (value: string) => void` (Required) — Input tracking string callback payload pipeline.
  - `placeholder?: string` (Optional) — Text placeholder description helper.
  - `className?: string` (Optional) — Structural class layout modifiers.

#### 8. Dropzone
- **Purpose:** Universal drag-and-drop file uploader block.
- **UX Alignment:** Intercepts data arrays locally, executing rapid format checks against permitted MIME or extension formats before committing files to memory to prevent uploading broken binary streams. Completely keyboard accessible.
- **Properties & Constraints:**
  - `onFilesAccepted: (files: File[]) => void` (Required) — Hand-off stream executing context ingestion.
  - `acceptedMimeTypes?: string[]` (Optional) — Strict formats filter list (like `['text/plain', 'text/csv']`).
  - `maxSizeInBytes?: number` (Optional) — File capacity safety ceiling constraint. Defaults to `10485760` (10MB).
  - `promptMessage?: string` (Optional) — Primary call-to-action text prompt message.
  - `helperMessage?: string` (Optional) — Secondary technical description tracking instructions beneath the prompt.

#### 9. Modal
- **Purpose:** Central action confirmation card overlay popover panel.
- **UX Alignment:** Intercepts keyboard focus loops to lock tab selections completely inside the overlay element block, natively resolving window dismiss actions whenever an operator clicks the backdrop or presses the `Escape` key.
- **Properties & Constraints:**
  - `isOpen: boolean` (Required) — Global overlay activation flag.
  - `onClose: () => void` (Required) — Collapse selection dispatch link.
  - `title: string` (Required) — High-priority header descriptive summary label.
  - `children: React.ReactNode` (Required) — Action prompt warnings, sub-configurations, or control buttons.
  - `maxWidthClass?: string` (Optional) — Adjusts maximum card width constraints based on content loads.

#### 10. Button
- **Purpose:** Multi-variant design click control node.
- **UX Alignment:** Wraps labels and icons uniformly on a single row, integrating hardware-friendly micro-press visual responses (`active:scale-[0.98]`) that don't trigger pixel repaints or layout shifting anomalies.
- **Properties & Constraints:**
  - `variant?: 'primary' | 'secondary' | 'destructive' | 'link'` — Controls appearance using central theme color palettes.
  - `isLoading?: boolean` (Optional) — Injects an asynchronous spinning loader and freezes actions safely during processing loops.
  - Standard HTML button parameters (`disabled`, `onClick`, `type`, etc.) are fully supported.

#### 11. Badge
- **Purpose:** Status tracking categorization pill.
- **UX Alignment:** Uses specific layout alignment primitives to prevent tags from altering baseline heights, and relies on high-contrast status colors that adapt automatically in light or dark mode layers.
- **Properties & Constraints:**
  - `variant?: 'success' | 'warning' | 'error' | 'neutral'` — Mapped semantic status category.
  - `isAlert?: boolean` (Optional) — Toggles an asynchronous alert pulse ring overlay graphic.
  - `className?: string` (Optional) — Custom padding, text casing, or tracking adjustments.

#### 12. ProgressBar
- **Purpose:** Linear processing metrology track loader.
- **UX Alignment:** Leverages hardware-accelerated CSS transform properties (`scaleX`) to achieve smooth, fluid animation loops without slowing down continuous background text parsing pipelines.
- **Properties & Constraints:**
  - `progress: number` (Required) — Mathematical scale target integer bound tightly between `0` and `100`.
  - `variant?: 'default' | 'status'` (Optional) — Toggles between a standard layout accent color or adaptive hazard alert color fills.
  - `className?: string` (Optional) — Structural utility classes for custom height adjustments.

#### 13. TaskQueue
- **Purpose:** Sequential asynchronous pipeline container slot.
- **UX Alignment:** Stacks running background threads vertically within a clean scrolling panel (`overflow-y-auto`) to isolate process sequences without expanding or jittering surrounding grid cards.
- **Properties & Constraints:**
  - `children: React.ReactNode` (Required) — Staged rows, operational parameters, or execution log lists.
  - `count: number` (Required) — Count evaluation number driving neutral standby views when empty.
  - `maxHeightClass?: string` (Optional) — Max vertical sizing constraint before containing scroll bounds.
  - `emptyMessage?: string` (Optional) — Customizable placeholder helper message displayed inside empty queues.

#### 14. TaskRow
- **Purpose:** Individual tracking pipeline context node layout card.
- **UX Alignment:** Binds names, operational updates, and active metrics cleanly into a single card block, mapping text values safely across light/dark contrast configurations.
- **Properties & Constraints:**
  - `title: string` (Required) — Name of the current background thread pipeline job.
  - `subtitle: string` (Required) — Detailed status description or runtime telemetry markers.
  - `statusIndicator?: React.ReactNode` (Optional) — Dynamic spin symbols, status checkmarks, or action icons.
  - `variant?: 'default' | 'active' | 'completed'` — Dictates background focus color states matching semantic tokens.
  - `className?: string` (Optional) — Utility overrides mapping specific background properties.

#### 15. ClickableCard
- **Purpose:** Interactive navigation data panel link card.
- **UX Alignment:** Employs native semantic button configurations, deep horizontal hover transitions, and accessibility outlines to help users browse configurations safely via mouse or keyboard tracking.
- **Properties & Constraints:**
  - `children: React.ReactNode` (Required) — Header layouts, metrics, or description text blocks.
  - `showArrow?: boolean` (Optional) — Shows an absolute right chevron arrow symbol indicator.
  - Standard HTML button parameters are fully supported.

#### 16. AlertCard
- **Purpose:** Icon-driven diagnostic status notification panel.
- **UX Alignment:** Implements a sharp left-side border accent to highlight parameter errors instantly, and isolates tech code snippets inside a clean, light-safe component envelope that handles manual newline literals smoothly.
- **Properties & Constraints:**
  - `children: React.ReactNode` (Required) — Human-readable issue description or instructions.
  - `variant?: 'info' | 'warning' | 'error'` — Level of alert severity mapping semantic tokens.
  - `technicalLog?: string` (Optional) — Raw backend trace text block. Automatically maps newline characters (`\n`) to distinct layout lines.
  - `className?: string` (Optional) — Structural utility margin adjustments.

#### 17. MetricCard
- **Purpose:** Statistical metrics telemetry widget.
- **UX Alignment:** Highlights high-priority performance calculations using oversized typography tracking weights and fluid type sizes so calculations stay readable at a glance inside busy dashboards.
- **Properties & Constraints:**
  - `label: string` (Required) — Upper system tracker title.
  - `value: string | number` (Required) — Oversized metric value string (like `"48.2 T/s"`, `"94.2%"`).
  - `subtext?: string` (Optional) — Lower explanation or context description text line.
  - `variant?: 'default' | 'large'` (Optional) — Adjusts typographic weights based on visual priorities.

#### 18. DetailTable
- **Purpose:** Two-column structural key-value attribute metadata list.
- **UX Alignment:** Uses responsive element flex layouts and strict word-break formatting rules (`break-all whitespace-pre-wrap`) to prevent long model hashes, tensor file IDs, or API paths from breaking page layouts.
- **Properties & Constraints:**
  - `data: { key: string; value: string | number | React.ReactNode }[]` (Required) — Configuration settings array maps.
  - `className?: string` (Optional) — Custom structural class modifications.

#### 19. CodeBlock
- **Purpose:** Safe Atomic Character Token Splitter and Syntax Highlighter.
- **UX Alignment:** Processes raw code strings cleanly using lookahead text fragments, letting React handle bracket escaping safely without needing massive code libraries or leaking unparsed tokens during theme swaps.
- **Properties & Constraints:**
  - `code: string` (Required) — Programmatic code snippet text block string array.
  - `language?: string` (Optional) — Syntax indicator string displayed in the header strip (like `"python"`, `"tsx"`).
  - `className?: string` (Optional) — Custom style modifications.

#### 20. MarkdownViewer
- **Purpose:** Local runtime token processor and streaming text markdown wrapper.
- **UX Alignment:** Standardizes typography sizes, bullet configurations, and blockquote backgrounds for long-form model evaluations and streaming responses to prevent incoming text flows from cluttering presentation scripts.
- **Properties & Constraints:**
  - `content: string` (Required) — Raw markdown content strings received from long-running text streaming loops.
  - `variant?: 'default' | 'embedded'` (Optional) — Toggles between a self-contained card layout or a raw block for sub-view nesting.
  - `className?: string` (Optional) — Style extensions for custom container metrics.

#### 21. ChatInputBar
- **Purpose:** Central conversational action interface text input container.
- **UX Alignment:** Provides a persistent, self-expanding multi-line input box that intercepts keyboard `Enter` submissions (while protecting `Shift+Enter` breaks) and freezes action layouts safely during ongoing generation loops.
- **Properties & Constraints:**
  - `value: string` (Required) — Current buffer text string mapping the active query.
  - `onChange: (value: string) => void` (Required) — Transformation tracking text callback pipeline.
  - `onSend: () => void` (Required) — Core execution dispatch link triggered upon message dispatch.
  - `isProcessing: boolean` (Required) — Global activation flag that freezes inputs and toggles action layouts during generation loops.
  - `onAbort?: () => void` (Optional) — Asynchronous termination pipeline callback link used to disconnect active streams prematurely.
  - `placeholder?: string` (Optional) — Target placeholder descriptor helper text string.

#### 22. SummaryCard
- **Purpose:** High-priority analytical insight description box.
- **UX Alignment:** Leverages oversized typography line weights, relative border bars, and structural sparkle anchors to display plain-language AI conclusions clearly above technical data grids or tables.
- **Properties & Constraints:**
  - `text: string` (Required) — Analytical insight narrative or plain-language model summary text block.
  - `variant?: 'default' | 'highlighted'` (Optional) — Controls background highlight weighting configurations and adds a functional sparkle visual anchor.
  - `className?: string` (Optional) — Custom macro-grid alignment modifiers.

#### 23. ResizableSplitter
- **Purpose:** Generic dual-panel adjustable screen layout splitter primitive.
- **UX Alignment:** Replaces rigid system CSS layout columns with dynamic flex boxes and global pointer capture event loop hooks, giving users the agency to expand workspace areas without breaking line boundaries or causing text jitter loops.
- **Properties & Constraints:**
  - `leftPanel: React.ReactNode` (Required) — Content component matrix displayed inside the adjustable left workspace space.
  - `rightPanel: React.ReactNode` (Required) — Content component matrix displayed inside the right fill workspace space.
  - `initialLeftWidth?: number` (Optional) — Custom structural start alignment variable percentage (Defaults to `50`).
  - `minPercentage?: number` (Optional) — Safety floor limit preventing layouts from collapsing entirely under short thresholds (Defaults to `25`).
  - `maxPercentage?: number` (Optional) — Safety ceiling limit guarding structural balances (Defaults to `75`).

#### 24. ShieldLogo & SpinningShieldLogo (`BrandLogo.tsx`)
- **Purpose:** Premium vector identity anchors for static branding and interactive touchpoints.
- **UX Alignment:** Replaces heavy, rasterized images with a crisp, multi-layered glassmorphic design that matches modern tech interfaces. The static asset keeps page loads exceptionally light, while the interactive variant utilizes high-frequency rendering loops to ensure smooth, natural 3D deceleration physics when user focus shifts away.
- **Properties & Constraints:**
  - `size?: number` (Optional) — Precise horizontal and vertical pixel bounding scale for the vector asset canvas (Defaults to `80`).

---

## 🛠️ Composition Playbook
> How to build new self-contained pages using the registry.

When developers create a new panel, they must adhere to this standard structure to align with scroll containment boundaries, semantic color variable indirections, and mobile responsive grids:

```tsx
import { TabPanel } from '../components/layout/TabPanel'
import { PageHeader } from '../components/layout/PageHeader'
import { MetricCard, TaskQueue, TaskRow, SummaryCard, Button } from '../components/ui'

export default function NewFeaturePage() {
  const handleAction = () => console.log("Fired parameter compilation workflow...")

  return (
    /* 1. Always open with TabPanel to grant immediate, clean scroll containment */
    <TabPanel className="p-0" isFluid={true}>
      
      {/* 2. Standardize headers and actionable buttons using PageHeader */}
      <PageHeader 
        title="Feature Page Title"
        subtitle="Localized container telemetry logs monitor workspace"
        actions={
          <Button variant="primary" onClick={handleAction}>Execute Context Sync</Button>
        }
      />

      {/* 3. Handle page content spacing inside a macro-envelope wrapper */}
      <div className="px-6 md:px-10 py-6 space-y-6">
        
        {/* 4. Highlight plain-language conclusions via a SummaryCard */}
        <SummaryCard 
          text="Inference analytics suggest standard container state stability. No anomalies register." 
          variant="highlighted" 
        />

        {/* 5. Implement responsive, mobile-first CSS Grids */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start w-full">
          
          {/* Main Content Workspace (takes 2/3 space on large displays) */}
          <div className="lg:col-span-2 space-y-4">
            <TaskQueue count={1}>
              <TaskRow 
                title="Active Workload Process Thread" 
                subtitle="Processing localized data rows synchronously..." 
                variant="active" 
              />
            </TaskQueue>
          </div>

          {/* Sidebar Parameters Workspace (takes 1/3 space on large displays) */}
          <div className="w-full">
            <MetricCard label="System Load Rate" value="94.2%" subtext="Localized load balancing metrics" />
          </div>

        </div>
      </div>
    </TabPanel>
  )
}
```
