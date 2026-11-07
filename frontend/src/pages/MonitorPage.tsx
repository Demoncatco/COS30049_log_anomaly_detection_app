import { AlertTriangle, CheckCircle2, Play, Square } from 'lucide-react'
// Align all interface wrappers and view nodes directly to the design system blueprint
import { TabPanel } from '../components/layout/TabPanel'
import { Button, Badge, ProgressBar, ClickableCard } from '../components/ui'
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
          <Button
            variant={isRunning ? 'destructive' : 'primary'}
            onClick={onToggleAgent}
            isLoading={isBusy}
            className="h-[57px] px-6 text-[24px] flex items-center gap-3 rounded-[12px] font-bold"
          >
            {isRunning ? (
              <>
                <Square className="h-6 w-6 fill-current" aria-hidden="true" />
                <span>{isBusy ? 'Stopping...' : 'Stop Agent'}</span>
              </>
            ) : (
              <>
                <Play className="h-6 w-6 fill-current" aria-hidden="true" />
                <span>{isBusy ? 'Starting...' : 'Start Agent'}</span>
              </>
            )}
          </Button>

          {/* High-contrast Badge component adapts styling variables automatically */}
          <div className="ml-auto">
            <Badge variant={isRunning ? 'success' : 'neutral'} className="text-[18px] px-4 py-1.5 rounded-full capitalize font-semibold tracking-normal">
              {isRunning ? 'Running' : 'Idle'}
            </Badge>
          </div>
        </div>

        {/* System performance diagnostics section */}
        <div className="mt-14 grid grid-cols-2 gap-10 pl-10 max-w-[800px]">
          <div>
            <span className="block text-[28px] font-semibold text-txt-muted select-none">Processor use</span>
            <span className="block text-[64px] font-bold tracking-tight text-white leading-none mt-4">{agent.processorUse}</span>
          </div>
          <div>
            <span className="block text-[28px] font-semibold text-txt-muted select-none">Memory use</span>
            <span className="block text-[64px] font-bold tracking-tight text-white leading-none mt-4">{agent.memoryUse}</span>
          </div>
        </div>

        {/* Real-time parser operations tracking */}
        <h2 className="mt-14 font-semibold text-[28px] text-txt-muted select-none">Currently parsing</h2>
        <div className="mt-4 max-w-[800px]">
          {agent.currentFile ? (
            <div className="space-y-4 rounded-[12px] bg-surface-card/60 p-5 border border-stroke">
              <div className="flex justify-between text-[24px] text-white font-mono">
                <span>{agent.currentFile.name} — {agent.currentFile.progress}%</span>
              </div>
              {/* Hardware-accelerated transitions for tracking background stream metrics */}
              <ProgressBar progress={agent.currentFile.progress} className="h-4 bg-surface" />
            </div>
          ) : (
            <p className="text-[22px] text-txt-muted">
              {isRunning
                ? 'All files are parsed. Upload more on the Upload & search page.'
                : 'The agent is stopped, so nothing is being parsed right now.'}
            </p>
          )}
        </div>

        {/* Sequential incident and threat alert log feed */}
        <h2 className="mt-14 font-semibold text-[28px] text-txt-muted select-none">Recent alerts</h2>
        {agent.recentAlerts.length === 0 ? (
          <p className="mt-3 text-[22px] text-txt-muted">No alerts yet.</p>
        ) : (
          <div className="mt-4 space-y-5 max-w-[900px]">
            {agent.recentAlerts.map((alert) => {
              const hasAnomalies = alert.anomalyCount > 0
              return (
                /* ClickableCard links dashboard items into matching design row class filters */
                <ClickableCard
                  key={alert.sessionId}
                  onClick={() => onOpenAlertSession(alert.sessionId)}
                  showArrow={false}
                  className={hasAnomalies ? "design-alert-row-error min-h-[85px] p-5" : "design-alert-row-success min-h-[85px] p-5"}
                >
                  <div className="flex items-center gap-4 w-full text-white">
                    {hasAnomalies ? (
                      <AlertTriangle className="h-8 w-8 shrink-0 text-[var(--status-error-icon)]" strokeWidth={2} aria-hidden="true" />
                    ) : (
                      <CheckCircle2 className="h-8 w-8 shrink-0 text-[var(--status-success)]" strokeWidth={2} aria-hidden="true" />
                    )}
                    
                    <span className="text-[24px] font-bold truncate flex-1">
                      {alert.label} — {hasAnomalies ? `${alert.anomalyCount} anomalies` : 'clear'}
                    </span>
                    
                    <span className="shrink-0 text-[18px] text-white/80 font-medium">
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