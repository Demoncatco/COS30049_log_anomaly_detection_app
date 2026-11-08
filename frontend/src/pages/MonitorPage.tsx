import { AlertTriangle, CheckCircle2, HelpCircle, Info, Play, Square } from 'lucide-react'
// Align all interface wrappers and view nodes directly to the design system blueprint
import { TabPanel } from '../components/layout/TabPanel'
import { Button, Badge, TaskRow, ClickableCard } from '../components/ui'
import type { AgentState } from '../lib/types'

interface MonitorPageProps {
  agent: AgentState
  isBusy: boolean
  onChangeModel: (model: string) => void
  onToggleAgent: () => void
  onOpenAlertSession: (sessionId: string) => void
}

export default function MonitorPage({ agent, isBusy, onChangeModel: _onChangeModel, onToggleAgent, onOpenAlertSession }: MonitorPageProps) {
  const isRunning = agent.status === 'running'

  // Convert raw string models array to match custom prefix options requirements
  // This has been removed from interface to reduce non-technical user confusion
  // We'll retain the functionality, and may including it in settings later on
  const modelOptions = agent.availableModels.map(m => ({
    value: m.value,
    label: `Model: ${m.label}`
  }))
  void modelOptions // Kept for the future settings panel; void stops the unused-variable error

  return (
    // TabPanel grants immediate scroll isolation layer boundaries to prevent main menu jumping
    <TabPanel className="h-full overflow-y-auto p-0" isFluid={true}>
      <div className="max-w-[1140px] px-10 pb-12 pt-12">
        
        {/* Top control bar for selection parameters and engine switch controls */}
        <div className="flex items-center gap-8">

          {/* Centralized multi-variant Button instead of custom control hooks */}
          {/* Red "Stop" while running, green "Start" while stopped, matching the Figma colours */}
          <Button
            variant={isRunning ? 'destructive' : 'secondary'}
            onClick={onToggleAgent}
            isLoading={isBusy}
            className={
              isRunning
                ? "h-[78px] px-5 text-[32px] gap-3 rounded-[10px] font-bold border-[var(--status-error)]"
                : "h-[78px] px-5 text-[32px] gap-3 rounded-[10px] font-bold bg-[var(--status-success-bg)] border-[var(--status-success-line)] text-[var(--status-success)] hover:bg-[var(--status-success-bg)] hover:brightness-110"
            }
          >
            {isRunning ? (
              <>
                <Square className="h-8 w-8" strokeWidth={1.75} aria-hidden="true" />
                <span>{isBusy ? 'Stopping...' : 'Stop Agent'}</span>
              </>
            ) : (
              <>
                <Play className="h-8 w-8" strokeWidth={1.75} aria-hidden="true" />
                <span>{isBusy ? 'Starting...' : 'Start Agent'}</span>
              </>
            )}
          </Button>

          {/* High-contrast Badge component adapts styling variables automatically */}
          <div className="ml-auto">
            {/* Small status pill, as in the Figma design */}
            <Badge variant={isRunning ? 'success' : 'neutral'} className="h-[38px] px-5 rounded-full text-[16px] font-normal tracking-normal shadow-none">
              {isRunning ? 'Running' : 'Idle'}
            </Badge>
          </div>
        </div>

        {/* System performance diagnostics section */}
        {/* Plain words ("Low", "Moderate") instead of percentages, for non-technical users */}
        <div className="mt-14 grid grid-cols-2 gap-10 pl-20 max-w-[900px]">
          <div>
            <span className="block text-[28px] font-semibold text-txt-muted select-none">Processor use</span>
            <span className="block text-[64px] font-bold leading-none text-txt-primary mt-5">{agent.processorUse}</span>
          </div>
          <div>
            <span className="block text-[28px] font-semibold text-txt-muted select-none">Memory use</span>
            <span className="block text-[64px] font-bold leading-none text-txt-primary mt-5">{agent.memoryUse}</span>
          </div>
        </div>

        {/* Real-time parser operations tracking */}
        <h2 className="mt-12 font-semibold text-[28px] text-txt-muted select-none">Currently parsing</h2>
        <div className="mt-4">
          {agent.currentFile ? (
            // Same navy-fill row as the Upload queue, just larger
            // Says "processing" rather than a percentage, because the backend doesn't report exact progress yet
            <TaskRow
              size="lg"
              title={`${agent.currentFile.name} — ${agent.currentFile.stage === 'waiting' ? 'saving' : 'analysing'}`}
              subtitle={agent.currentFile.stage === 'waiting' ? 'Being saved' : 'Being checked for anomalies now'}
              progress={agent.currentFile.progress}
            />
          ) : (
            <p className="text-[22px] text-txt-muted">
              {agent.connected === false
                ? "Can't reach Anomalous's background service. Check that the server is running."
                : isRunning
                  ? 'All files are processed. Upload more on the Upload & search page.'
                  : 'The agent is stopped. Press Start Agent to check new files again.'}
            </p>
          )}
        </div>

        {/* Sequential incident and threat alert log feed */}
        <h2 className="mt-14 font-semibold text-[28px] text-txt-muted select-none">Recent alerts</h2>
        {agent.recentAlerts.length === 0 ? (
          <p className="mt-3 text-[22px] text-txt-muted">No results yet. Analysed log files will appear here.</p>
        ) : (
          <div className="mt-4 space-y-6">
            {agent.recentAlerts.map((alert) => {
              const outcome = alert.outcome ?? 'checked'
              const hasAnomalies = outcome === 'checked' && alert.anomalyCount > 0
              // Plain-language result for each file
              const resultText =
                outcome === 'unsupported' ? 'format not supported yet'
                : outcome === 'failed' ? "couldn't be checked"
                : hasAnomalies ? `${alert.anomalyCount} ${alert.anomalyCount === 1 ? 'anomaly' : 'anomalies'}`
                : 'clear'
              return (
                // Outlined rows with a coloured icon, as in the Figma design
                <ClickableCard
                  key={alert.sessionId}
                  onClick={() => onOpenAlertSession(alert.sessionId)}
                  showArrow={false}
                  className="min-h-[85px] rounded-[16px] bg-transparent px-5 py-0 hover:bg-surface-card/50"
                >
                  <div className="flex items-center gap-4 w-full">
                    {/* Icon matches the result: warning, tick, or a neutral sign when the file can't be checked */}
                    {outcome === 'unsupported' ? (
                      <Info className="h-10 w-10 shrink-0 text-txt-muted" strokeWidth={1.25} aria-hidden="true" />
                    ) : outcome === 'failed' ? (
                      <HelpCircle className="h-10 w-10 shrink-0 text-txt-muted" strokeWidth={1.25} aria-hidden="true" />
                    ) : hasAnomalies ? (
                      <AlertTriangle className="h-10 w-10 shrink-0 text-[var(--status-error-icon)]" strokeWidth={1.25} aria-hidden="true" />
                    ) : (
                      <CheckCircle2 className="h-10 w-10 shrink-0 text-[var(--status-success)]" strokeWidth={1.25} aria-hidden="true" />
                    )}
                    
                    <span className={`text-[32px] truncate flex-1 ${outcome === 'checked' ? '' : 'text-txt-muted'}`}>
                      {alert.label} — {resultText}
                    </span>
                    
                    <span className="shrink-0 text-[18px] text-txt-muted">
                      {alert.timeAgo}
                    </span>
                  </div>
                </ClickableCard>
              )
            })}
          </div>
        )}
      </div>
    </TabPanel>
  )
}