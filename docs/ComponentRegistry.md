# 📂 Frontend Component Registry
> Detailed breakdown of the frontend building blocks.

Welcome to the component design language and architecture specification. This registry contains **18 presentation and layout primitives** optimized specifically for **React 19**, **Vite 8**, and **Tailwind CSS v4** configurations. 

This UI kit is built to communicate asynchronously with a local **FastAPI** inference backend container. It uses structural and semantic styling variables (`bg-surface`, `border-stroke`, etc.) to support seamless, zero-rebuild runtime theme switching between Light and Dark mode without interrupting long-running text streaming loops.

---

## 🏛️ Directory Structure
> How components are organized.

To maintain clean module boundaries, components are strictly separated into two architectural folders:
- `src/components/layout/`: Macroscopic wrappers handling page boundaries, scroll isolation, and view states.
- `src/components/ui/`: Atomic elements containing layout configurations, micro-interactions, or data slots.

---

## 📑 Component API Reference
> All custom components for pages.

### 1. Structural Layout

#### 1. AppLayout
- **Purpose:** The definitive browser outer viewport containment box.
- **UX Alignment:** Enforces strict window dimensions (`h-screen w-screen overflow-hidden`) to eliminate page layout shifts or mobile scroll bouncing when text loops parse heavy tokens into view.
- **Properties & Constraints:**
  - `children: React.ReactNode` (Required) — The internal dashboard panel or workflow tabs matrix.
  - `topBar?: React.ReactNode` (Optional) — Top navigation navbar element spanning the full window width.
- **Modification Tip:** To map out an application sidebar layout, insert an adjacent `<aside>` tag block immediately below the `topBar` rendering container inside `AppLayout.tsx`.

#### 2. PersistentTabs
- **Purpose:** Background visibility management framework.
- **UX Alignment:** Concurrently mounts all component views to shield active execution variables (like streaming web sockets, SSE text pipes) from unmounting cycle bugs when users swap tabs.
- **Properties & Constraints:**
  - `tabs: { id: string; content: React.ReactNode }[]` (Required) — List array holding active feature screens.
  - `activeTabId: string` (Required) — Controlled selection string mapping the target visibility context.
- **Modification Tip:** Visibility states toggle safely using native Tailwind `block` vs `hidden` classes to protect active lifecycle processes.

#### 3. TabPanel
- **Purpose:** Isolated layout panel scroller box.
- **UX Alignment:** Implements a strict scrolling bounding layer (`overflow-y-auto`) to isolate internal page views seamlessly without causing scrolling layout conflicts with sidebars or main menus.
- **Properties & Constraints:**
  - `children: React.ReactNode` (Required) — Visual feature elements assigned to the dashboard views.
  - `className?: string` (Optional) — Utility overrides mapping specific micro-paddings or bounds adjustments.

#### 4. NavMenu
- **Purpose:** Horizontal interactive category header bar.
- **UX Alignment:** Standardizes workflow selections with semantic accessibility markers (`role="tablist"`), focus highlighting, and custom context bottom indicator loops.
- **Properties & Constraints:**
  - `tabs: { id: string; label: string; icon?: React.ComponentType }[]` (Required) — Menu routing array layout maps.
  - `activeTabId: string` (Required) — State tracker matching the active index selection.
  - `onChange: (id: string) => void` (Required) — Core hook callback pipeline routing up updates to parent states.

---

### 2. Atomic Primitives (`src/components/ui/`)

#### 5. DropdownMenu
- **Purpose:** Custom option selector popover.
- **UX Alignment:** Maps text arrays smoothly into choice selection triggers and relies on specialized click filters to cleanly handle overlay dropdown collapses when clicks fall outside the box.
- **Properties & Constraints:**
  - `options: { value: string; label: string }[]` (Required) — Target database model array lists.
  - `selectedValue: string` (Required) — Controlled current parameters context token selector.
  - `onChange: (value: string) => void` (Required) — Upstream dispatch action hook.
  - `labelPlaceholder?: string` (Optional) — Standby string when no token match registers.

#### 6. SearchBar
- **Purpose:** Real-time collection query text field filter.
- **UX Alignment:** Positions search graphics absolutely inside an input box to maintain strict height limits (`h-9`) matching adjacent control buttons.
- **Properties & Constraints:**
  - `value: string` (Required) — Current filter character buffer.
  - `onChange: (value: string) => void` (Required) — Input tracking string callback payload pipeline.
  - `placeholder?: string` (Optional) — Text helper.

#### 7. Dropzone
- **Purpose:** Universal drag-and-drop uploader block.
- **UX Alignment:** Intercepts data arrays locally, executing rapid type checks against MIME formats before committing files to memory to avoid uploading broken data.
- **Properties & Constraints:**
  - `onFilesAccepted: (files: File[]) => void` (Required) — Hand-off stream executing context ingestion.
  - `acceptedMimeTypes?: string[]` (Optional) — Strict formats filter list (like `['text/plain']`).
  - `maxSizeInBytes?: number` (Optional) — File capacity safety ceiling constraint. Defaults to `10485760` (10MB).

#### 8. Modal
- **Purpose:** Central action confirmation card overlay.
- **UX Alignment:** Intercepts keyboard loops to lock tab selections completely inside the overlay element block, natively resolving window dismiss actions whenever an operator presses the `Escape` key.
- **Properties & Constraints:**
  - `isOpen: boolean` (Required) — Global activation flag.
  - `onClose: () => void` (Required) — Collapse dispatch link.
  - `title: string` (Required) — High-priority header descriptive summary label.
  - `children: React.ReactNode` (Required) — Action prompt warnings or secondary buttons.

#### 9. Button
- **Purpose:** Multi-variant design click control node.
- **UX Alignment:** Wraps labels and icons uniformly on a single horizontal row (`whitespace-nowrap`), integrating micro-press visual responses (`active:scale-[0.98]`) that don't trigger pixel repaints.
- **Properties & Constraints:**
  - `variant?: 'primary' | 'secondary' | 'destructive' | 'link'` — Controls appearance using central theme color palettes.
  - `isLoading?: boolean` (Optional) — Injects a spinning loader and freezes actions safely during processing loops.
  - Standard HTML button parameters (`disabled`, `onClick`, `type`, etc.) are fully supported.

#### 10. Badge
- **Purpose:** Status tracking categorization pill.
- **UX Alignment:** Uses specific layout alignment primitives to prevent tags from throwing off line heights. Uses high-contrast status colors that adapt automatically in light or dark mode.
- **Properties & Constraints:**
  - `variant?: 'success' | 'warning' | 'error' | 'neutral'` — Mapped semantic status category.
  - `isAlert?: boolean` (Optional) — Toggles an asynchronous alert pulse ring overlay graphic.

#### 11. ProgressBar
- **Purpose:** Linear processing metrology track loader.
- **UX Alignment:** Leverages hardware-accelerated CSS properties (`scaleX`, `will-change-transform`) to achieve smooth animation loops without slowing down continuous text parsing pipelines.
- **Properties & Constraints:**
  - `progress: number` (Required) — Mathematical scale target integer bound tightly between `0` and `100`.

#### 12. TaskQueue
- **Purpose:** Sequential asynchronous pipeline container slot.
- **UX Alignment:** Stacks background threads vertically within a clean scrolling panel (`overflow-y-auto`) to isolate process sequences without expanding the surrounding grid layout.
- **Properties & Constraints:**
  - `children: React.ReactNode` (Required) — Staged rows or operational execution log lists.
  - `count: number` (Required) — Count evaluation number driving neutral standby views when empty.

#### 13. TaskRow
- **Purpose:** Individual tracking pipeline context node.
- **UX Alignment:** Binds names, tracking metrics, and active states cleanly into a single card block.
- **Properties & Constraints:**
  - `title: string` (Required) — Name of the current thread process job.
  - `subtitle: string` (Required) — Detailed status description or runtime telemetry markers.
  - `statusIndicator?: React.ReactNode` (Optional) — Dynamic spin symbols or icons.
  - `variant?: 'default' | 'active' | 'completed'` — Dictates background focus color states.

#### 14. ClickableCard
- **Purpose:** Interactive navigation data panel link card.
- **UX Alignment:** Adds deep horizontal hover transitions and accessibility outlines to help users easily browse down into advanced configuration parameters.
- **Properties & Constraints:**
  - `children: React.ReactNode` (Required) — Header layouts, metrics, or description text.
  - `showArrow?: boolean` (Optional) — Shows an absolute right chevron arrow symbol indicator.

#### 15. AlertCard
- **Purpose:** Icon-driven diagnostic notification panel.
- **UX Alignment:** Implements a sharp left-side border accent to highlight errors instantly, and separates error texts from technical code parameters with clean lines to keep content readable.
- **Properties & Constraints:**
  - `children: React.ReactNode` (Required) — Human-readable issue description.
  - `variant?: 'info' | 'warning' | 'error'` — Level of alert severity.
  - `technicalLog?: string` (Optional) — Raw backend trace text block. Automatically maps newline literals (`\n`) to distinct layout lines.

#### 16. MetricCard
- **Purpose:** Statistical metrics telemetry widget.
- **UX Alignment:** Highlights high-priority performance calculations using oversized typography weights so metrics stay readable at a glance inside dashboard panels.
- **Properties & Constraints:**
  - `label: string` (Required) — Upper system tracker title.
  - `value: string | number` (Required) — Oversized metric value string (like `"48.2 T/s"`).
  - `subtext?: string` (Optional) — Lower explanation or context description text line.

#### 17. DetailTable
- **Purpose:** Two-column structural key-value attribute metadata list.
- **UX Alignment:** Uses strict word-break formatting rules (`break-all whitespace-pre-wrap`) to prevent long model hashes, tensor file IDs, or API paths from breaking horizontal page grid layouts.
- **Properties & Constraints:**
  - `data: { key: string; value: string | number | React.ReactNode }[]` (Required) — Configuration settings array maps.

#### 18. CodeBlock
- **Purpose:** Safe Atomic Character Token Splitter and Syntax Highlighter.
- **UX Alignment:** Processes raw code strings cleanly using lookahead text fragments, letting React handle bracket escaping safely without needing massive code libraries or leaking unparsed text.
- **Properties & Constraints:**
  - `code: string` (Required) — Programmatic code snippet text block string array.
  - `language?: string` (Optional) — Syntax indicator string displayed in the header strip (like `"python"`, `"tsx"`).

---

## 🛠️ Composition Playbook
> How to build new pages.

When developers create a new self-contained panel, they must adhere to this standard structure:

```tsx
import { TabPanel } from '../components/layout/TabPanel'
import { MetricCard, TaskQueue, TaskRow } from '../components/ui'

export default function NewFeaturePage() {
  return (
  /* Always open with TabPanel to grant immediate, clean scroll containment */
  <TabPanel className="space-y-6">
    
    {/* Handle page summary tracking line headers */}
    <div className="border-b border-stroke pb-4">
    <h2 className="text-base font-bold text-txt-primary">Feature Page Title</h2>
    </div>

    {/* Implement responsive, mobile-first CSS Grids */}
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start w-full">
    
    {/* Main Content Workspace (takes 2/3 space on large displays) */}
    <div className="lg:col-span-2 space-y-4">
      <TaskQueue count={1}>
      <TaskRow title="Active Workload Process" subtitle="Processing data rows..." variant="active" />
      </TaskQueue>
    </div>

    {/* Sidebar Parameters Workspace (takes 1/3 space on large displays) */}
    <div className="w-full">
      <MetricCard label="System Load Rate" value="94.2%" />
    </div>

    </div>
  </TabPanel>
  )
}
```
