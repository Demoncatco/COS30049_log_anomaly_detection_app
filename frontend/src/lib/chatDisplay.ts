// src/lib/chatDisplay.ts
//
// Makes the assistant's replies easier to read for non-technical users, without changing the backend.
// - Moves the developer "TELEMETRY" block (the full prompt as JSON) out of the answer.
// - Rewrites the router's status lines (tool names, file paths) in plain words.
// The original text is kept, so it can still be shown under "Technical details".

// The block reasoning.py adds before every answer: header, JSON prompt, and a "stream now" line
const TELEMETRY_BLOCK = /🔬 \*\*TELEMETRY:\*\*[\s\S]*?(?:⏳[^\n]*stream now\.\.\.\*\s*|$)/

/** Removes the telemetry block (also used before sending chat history back to the backend). */
export function stripTelemetry(text: string): string {
  return text.replace(TELEMETRY_BLOCK, '').trimStart()
}

// Plain names for the router's tools
const TOOL_WORDS: Record<string, string> = {
  scan_vault_directory: 'listing the stored files',
  read_vault_file: 'reading the file',
  analyse_file: 'checking the file',
  list_sessions: 'listing the flagged sessions',
  explain_session: 'explaining the session',
  search_logs: 'searching the logs',
}

// Router status lines (from summarise_for_router in reasoning.py) and their plain-word versions
const LINE_REWRITES: [RegExp, (...m: string[]) => string][] = [
  [/📂 \*\*Evaluating user request\.\.\.\*\*/, () => '📂 **Reading your question...**'],
  [/⚙️ \*\*Router resolved actions:\*\*/, () => '⚙️ **Steps taken:**'],
  // When no tool ran, the answer isn't based on the user's logs, so say so plainly
  [/🛑 \*\*No external repository adjustments required this turn\.\*\*/, () => '⚠️ **No log data was used for this answer, so it may not reflect your files. Try asking again.**'],
  [/⚡ \*\*Synthesizing investigation results\.\.\.\*\*/, () => '⚡ **Writing the answer...**'],
  [
    /analyse_file\('([^']*)'\): (\d+) of (\d+) sessions flagged\. Top blocks: ([^\n]*?)\.?$/m,
    (_, file, flagged, total, top) =>
      `Checked ${file}: ${flagged} of ${total} sessions look unusual` + (top && top !== 'none' ? ` (most unusual: ${top})` : ''),
  ],
  [
    /search_logs\('([^']*)'\) returned (\d+) matches\. Blocks in them: ([^.\n]*)\.[^\n]*/,
    (_, query, count, blocks) => `Searched for "${query}": ${count} matches` + (blocks && blocks !== 'none' ? ` (blocks: ${blocks})` : ''),
  ],
  [/explain_session\('([^']*)'\) done\./, (_, block) => `Looked up why ${block} was flagged`],
  [/list_sessions\('([^']*)'\) done\./, (_, file) => `Listed the flagged sessions in ${file}`],
  [/Successfully processed file: '([^']*)'/, (_, file) => `Read the start of ${file}`],
  [/Scanned absolute sandbox storage schema indices\./, () => 'Listed the stored log files'],
  [
    /(\w+) on '([^']*)' failed: ([^\n]*)/,
    (_, tool, target, reason) => `Couldn't finish ${TOOL_WORDS[tool] ?? tool} for ${target} (${reason.trim()})`,
  ],
  [/Failed transaction execution on path: ([^\n]*)/, (_, target) => `A step failed for ${target}`],
]

/** Rewrites the router's status text in plain words, line by line. */
export function friendlyStatusText(text: string): string {
  return text
    .split('\n')
    .map((line) => {
      for (const [pattern, rewrite] of LINE_REWRITES) {
        if (pattern.test(line)) return line.replace(pattern, rewrite as (...args: string[]) => string)
      }
      return line
    })
    .join('\n')
}

/**
 * Splits an assistant message into what users see and the technical part.
 * technical is the hidden telemetry (answers) or the original wording (status messages); empty if nothing changed.
 */
export function splitForDisplay(text: string, sourceLabel?: string): { shown: string; technical: string } {
  const source = sourceLabel?.toLowerCase() // the backend sends "ROUTER" / "PARSER"
  const telemetry = text.match(TELEMETRY_BLOCK)?.[0] ?? ''
  const withoutTelemetry = telemetry ? text.replace(telemetry, '') : text
  // Status messages get every rewrite; answers only get their header line changed, so the answer text is never altered
  const shown =
    source === 'router'
      ? friendlyStatusText(withoutTelemetry)
      : withoutTelemetry.replace(/⚡ \*\*Synthesizing investigation results\.\.\.\*\*/, '⚡ **Writing the answer...**')
  const changedWording = shown !== withoutTelemetry
  const technical = [telemetry.trim(), changedWording ? withoutTelemetry.trim() : ''].filter(Boolean).join('\n\n')
  return { shown: shown.trimStart(), technical }
}
