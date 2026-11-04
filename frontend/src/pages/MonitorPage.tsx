import { AlertTriangle, CheckCircle2, Play, Square } from 'lucide-react'
import { DangerButton, ProgressRow, SectionLabel, SelectBox, StatusPill, SuccessButton } from '../components/anomalous'
import type { AgentState } from '../lib/types'

interface MonitorPageProps {
  agent: AgentState
  isBusy: boolean
  onChangeModel: (model: string) => void
  onToggleAgent: () => void
  onOpenAlertSession: (sessionId: string) => void
}

// Page 3 of the Figma design: model choice and start/stop at the top,
// plain-language resource use ("Moderate", "Low") instead of raw percentages,
// the file being parsed, and recent alerts.
export default function MonitorPage({ agent, isBusy, onChangeModel, onToggleAgent, onOpenAlertSession }: MonitorPageProps) {
  const isRunning = agent.status === 'running'

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-[1140px] px-10 pb-12 pt-12">
        <div className="flex items-center gap-8">
          <SelectBox
            size="lg"
            prefix="Model: "
            ariaLabel="Model"
            options={agent.availableModels}
            value={agent.model}
            onChange={onChangeModel}
            className="w-fit min-w-[400px]"
          />
          {isRunning ? (
            <DangerButton onClick={onToggleAgent} disabled={isBusy} className="h-[78px] text-[32px]">
              <Square className="h-8 w-8" strokeWidth={1.75} aria-hidden="true" />
              {isBusy ? 'Stopping...' : 'Stop Agent'}
            </DangerButton>
          ) : (
            <SuccessButton onClick={onToggleAgent} disabled={isBusy} className="h-[78px] text-[32px]">
              <Play className="h-8 w-8" strokeWidth={1.75} aria-hidden="true" />
              {isBusy ? 'Starting...' : 'Start Agent'}
            </SuccessButton>
          )}
          <div className="ml-auto">
            <StatusPill running={isRunning} />
          </div>
        </div>

        <div className="mt-14 grid grid-cols-2 gap-10 pl-20">
          <div>
            <p className="text-[28px] font-semibold text-[var(--an-text-2)]">Processor use</p>
            <p className="mt-5 text-[64px] font-bold leading-none">{agent.processorUse}</p>
          </div>
          <div>
            <p className="text-[28px] font-semibold text-[var(--an-text-2)]">Memory use</p>
            <p className="mt-5 text-[64px] font-bold leading-none">{agent.memoryUse}</p>
          </div>
        </div>

        <SectionLabel className="mt-12 font-semibold">Currently parsing</SectionLabel>
        <div className="mt-4">
          {agent.currentFile ? (
            <ProgressRow
              size="lg"
              label={`${agent.currentFile.name} — ${agent.currentFile.progress}%`}
              progress={agent.currentFile.progress}
            />
          ) : (
            <p className="text-[22px] text-[var(--an-muted)]">
              {isRunning
                ? 'All files are parsed. Upload more on the Upload & search page.'
                : 'The agent is stopped, so nothing is being parsed right now.'}
            </p>
          )}
        </div>

        <SectionLabel className="mt-14 font-semibold">Recent alerts</SectionLabel>
        {agent.recentAlerts.length === 0 ? (
          <p className="mt-3 text-[22px] text-[var(--an-muted)]">No alerts yet.</p>
        ) : (
          <ul className="mt-4 space-y-6">
            {agent.recentAlerts.map((alert) => {
              const hasAnomalies = alert.anomalyCount > 0
              return (
                <li key={alert.sessionId}>
                  <button
                    type="button"
                    onClick={() => onOpenAlertSession(alert.sessionId)}
                    className="flex h-[85px] w-full items-center gap-4 rounded-[16px] border border-[var(--an-line)] px-5 text-left transition hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--an-blue)]"
                  >
                    {hasAnomalies ? (
                      <AlertTriangle className="h-10 w-10 shrink-0 text-[var(--an-red-icon)]" strokeWidth={1.25} aria-hidden="true" />
                    ) : (
                      <CheckCircle2 className="h-10 w-10 shrink-0 text-[var(--an-green-text)]" strokeWidth={1.25} aria-hidden="true" />
                    )}
                    <span className="truncate text-[32px]">
                      {alert.label} — {hasAnomalies ? `${alert.anomalyCount} anomalies` : 'clear'}
                    </span>
                    <span className="ml-auto shrink-0 text-[18px] text-[var(--an-text-2)]">{alert.timeAgo}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
