// src/lib/slashCommands.ts
//
// Chat slash commands. Each command matches one of the router's tools in backend/services/reasoning.py,
// so typing "/check my_file.log" reliably runs the right tool on the right file.
//
// How it works: the backend has no special slash-command handling, so a command is turned into a
// normal chat message that (1) states the request in plain words and (2) includes the exact tool call,
// in the same JSON shape as the router's own examples. The router then copies it instead of guessing.
//
// Keep this list in step with router_json_schema in reasoning.py if tools are added or renamed.

// The router only accepts these shapes (same patterns as reasoning.py)
export const LOG_FILE_PATTERN = /^[a-zA-Z0-9_/-]+\.log$/
export const BLOCK_ID_PATTERN = /^blk_-?[0-9]{1,20}$/
export const MAX_SEARCH_LENGTH = 300 // search_logs query maxLength

export type RouterTool =
  | 'scan_vault_directory'
  | 'read_vault_file'
  | 'analyse_file'
  | 'list_sessions'
  | 'explain_session'
  | 'search_logs'

export type ArgKind = 'logFile' | 'blockId' | 'text'

export interface SlashCommand {
  name: string // what the user types, e.g. "/check"
  aliases: string[] // other names that also work, e.g. older "/list"
  args: { name: string; kind: ArgKind; optional?: boolean }[]
  summary: string // shown in the suggestions list
  example: string
  tool: RouterTool | 'local' // 'local' commands run in the app and never reach the backend
}

export const SLASH_COMMANDS: SlashCommand[] = [
  {
    name: '/files',
    aliases: ['/scan'],
    args: [],
    summary: 'List the log files stored in Anomalous',
    example: '/files',
    tool: 'scan_vault_directory',
  },
  {
    name: '/check',
    aliases: ['/analyse', '/analyze', '/anomalies'],
    args: [{ name: 'file.log', kind: 'logFile' }],
    summary: 'Check a log file for anomalies',
    example: '/check raw_simulated_hdfs.log',
    tool: 'analyse_file',
  },
  {
    name: '/flagged',
    aliases: ['/list', '/sessions'],
    args: [{ name: 'file.log', kind: 'logFile' }],
    summary: 'List the sessions that were flagged as unusual in a log file',
    example: '/flagged raw_simulated_hdfs.log',
    tool: 'list_sessions',
  },
  {
    name: '/explain',
    aliases: ['/why'],
    args: [{ name: 'block id', kind: 'blockId' }],
    summary: 'Explain in plain words why a session was flagged',
    example: '/explain blk_-6195713037686055134',
    tool: 'explain_session',
  },
  {
    name: '/search',
    aliases: ['/find'],
    args: [
      { name: 'words', kind: 'text' },
      { name: 'file.log', kind: 'logFile', optional: true },
    ],
    summary: 'Find where something happened in the logs',
    example: '/search failed to delete block',
    tool: 'search_logs',
  },
  {
    name: '/read',
    aliases: ['/show', '/peek'],
    args: [{ name: 'file.log', kind: 'logFile' }],
    summary: 'Show the start of a log file and what it records',
    example: '/read raw_simulated_hdfs.log',
    tool: 'read_vault_file',
  },
  {
    name: '/help',
    aliases: ['/commands'],
    args: [],
    summary: 'Show all commands',
    example: '/help',
    tool: 'local',
  },
  {
    name: '/clear',
    aliases: ['/new'],
    args: [],
    summary: 'Start a new chat',
    example: '/clear',
    tool: 'local',
  },
]

// Finds a command by its name or one of its aliases (not case-sensitive)
export function findCommand(word: string): SlashCommand | undefined {
  const w = word.toLowerCase()
  return SLASH_COMMANDS.find((c) => c.name === w || c.aliases.includes(w))
}

export const isSlashCommand = (text: string) => text.trimStart().startsWith('/')

// What the command needs to run, once checked
export interface ParsedCommand {
  command: SlashCommand
  file?: string // log file the tool should use
  blockId?: string
  query?: string
}

export type ParseResult = { ok: true; value: ParsedCommand } | { ok: false; message: string }

/**
 * Checks a typed command before it is sent, so mistakes get a clear message instead of a confused answer.
 * knownFiles: log files stored in the vault. scopeFile: the file picked in "Ask about", used when no file is typed.
 */
export function parseCommand(input: string, knownFiles: string[], scopeFile?: string): ParseResult {
  const [word = '', ...rest] = input.trim().split(/\s+/)
  const command = findCommand(word)
  if (!command) {
    return { ok: false, message: `"${word}" isn't a command. Type / to see the commands you can use.` }
  }

  // Matches a typed file to a stored one, ignoring upper/lower case
  const resolveFile = (typed: string): ParseResult | string => {
    const stored = knownFiles.find((f) => f.toLowerCase() === typed.toLowerCase())
    const candidate = stored ?? typed // use the stored spelling, so "FILE.LOG" finds "file.log"
    if (!candidate.toLowerCase().endsWith('.log')) {
      return { ok: false, message: `${command.name} only works with .log files. "${typed}" isn't one.` }
    }
    if (!LOG_FILE_PATTERN.test(candidate)) {
      return {
        ok: false,
        message: `"${typed}" has characters the assistant can't use. File names can only contain letters, numbers, _ , - and /.`,
      }
    }
    if (knownFiles.length > 0 && !stored) {
      return { ok: false, message: `I can't find "${typed}". Type /files to see the stored files.` }
    }
    return stored ?? typed
  }

  // A file the command can fall back to when none is typed
  const scopeFallback = scopeFile && LOG_FILE_PATTERN.test(scopeFile) ? scopeFile : undefined

  switch (command.args[0]?.kind) {
    case undefined:
      return { ok: true, value: { command } }

    case 'logFile': {
      const typed = rest[0]
      if (!typed) {
        if (scopeFallback) return { ok: true, value: { command, file: scopeFallback } }
        return { ok: false, message: `Add a log file name, for example: ${command.example}` }
      }
      const file = resolveFile(typed)
      if (typeof file !== 'string') return file
      return { ok: true, value: { command, file } }
    }

    case 'blockId': {
      const blockId = rest[0]
      if (!blockId) return { ok: false, message: `Add a block id, for example: ${command.example}` }
      if (!BLOCK_ID_PATTERN.test(blockId)) {
        return { ok: false, message: `"${blockId}" isn't a block id. Block ids look like blk_-6195713037686055134.` }
      }
      return { ok: true, value: { command, blockId } }
    }

    case 'text': {
      // An optional file can be added as the last word, e.g. "/search failed delete my_file.log"
      let words = rest
      let file: string | undefined
      const last = rest[rest.length - 1]
      if (rest.length > 1 && last?.toLowerCase().endsWith('.log')) {
        const resolved = resolveFile(last)
        if (typeof resolved !== 'string') return resolved
        file = resolved
        words = rest.slice(0, -1)
      }
      const query = words.join(' ').replace(/[{}]/g, ' ').replace(/\s+/g, ' ').trim()
      if (!query) return { ok: false, message: `Add what to look for, for example: ${command.example}` }
      if (query.length > MAX_SEARCH_LENGTH) {
        return { ok: false, message: `That's too long to search for. Keep it under ${MAX_SEARCH_LENGTH} characters.` }
      }
      return { ok: true, value: { command, query, file: file ?? scopeFallback } }
    }
  }
}

// The exact tool call, written like the examples in the router's instructions
function toolCallFor(p: ParsedCommand): string {
  const call: Record<string, string> = { tool: p.command.tool }
  if (p.file) call.relative_file_path = p.file
  if (p.blockId) call.block_id = p.blockId
  if (p.query) call.query = p.query
  return JSON.stringify(call)
}

// The request in plain words, matching the wording of the router's rules
function requestFor(p: ParsedCommand): string {
  switch (p.command.tool) {
    case 'scan_vault_directory':
      return 'What log files are stored in the vault?'
    case 'analyse_file':
      return `Does the log file "${p.file}" have anomalies or suspicious sessions?`
    case 'list_sessions':
      return `List the flagged sessions of the log file "${p.file}".`
    case 'explain_session':
      return `Why was session ${p.blockId} flagged?`
    case 'search_logs':
      return p.file ? `Find lines about "${p.query}" in "${p.file}".` : `Find lines about "${p.query}".`
    case 'read_vault_file':
      return `Show the raw text at the start of the log file "${p.file}".`
    case 'local':
      return ''
  }
}

/**
 * Builds the message sent to the backend for a checked command: the request, then the exact tool call.
 * Keep it this short. The small router model reads the whole message, and extra instructions
 * (tested: a plain-English answer guide) made it skip the tool and answer without any log data.
 */
export function buildCommandMessage(p: ParsedCommand): string {
  return `${requestFor(p)}\nTool call to use: ${toolCallFor(p)}`
}

/** Builds the message for a normal question when a file is picked in "Ask about". */
export function buildScopedQuestion(question: string, scopeFile: string): string {
  return `${question}\n\n(This question is about the log file "${scopeFile}".)`
}

// ---------------------------------------------------------------------------------------------------
// Tab completion: suggestions for what the user is typing
// ---------------------------------------------------------------------------------------------------

export interface Suggestion {
  id: string
  kind: 'command' | 'file' | 'block' | 'hint' 
  label: string 
  detail?: string 
  description?: string
  insertText?: string 
}

export interface SuggestionContext {
  files: string[] // stored .log files the tools can use
  scopeFile?: string // file picked in "Ask about", listed first
  blocks: { id: string; source: string }[] // known block ids and where they came from
}

const MAX_SUGGESTIONS = 8

// "<file.log>" style text showing a command's arguments
export const argsHint = (c: SlashCommand) =>
  c.args.map((a) => (a.optional ? `[${a.name}]` : `<${a.name}>`)).join(' ')

/** Suggestions for the current input. Empty when nothing useful can be suggested (so Enter sends). */
export function getSuggestions(input: string, ctx: SuggestionContext): Suggestion[] {
  if (!input.startsWith('/')) return []
  const hasSpace = /\s/.test(input)

  // Still typing the command name: show matching commands
  if (!hasSpace) {
    const typed = input.toLowerCase()
    const exact = findCommand(typed)
    if (exact && exact.args.length === 0) return [] 
    return SLASH_COMMANDS
      .filter((c) => c.name.startsWith(typed) || c.aliases.some((a) => a.startsWith(typed)))
      .map((c) => ({
        id: `cmd-${c.name}`,
        kind: 'command' as const,
        label: c.name,
        detail: argsHint(c),
        description: c.summary,
        insertText: c.args.length ? `${c.name} ` : c.name,
      }))
  }

  // Typing the arguments of a command
  const [word, ...rest] = input.split(/\s+/)
  const command = findCommand(word)
  if (!command) return []
  const endsWithSpace = /\s$/.test(input)
  const words = rest.filter(Boolean)
  const current = endsWithSpace ? '' : words[words.length - 1] ?? ''
  const before = endsWithSpace ? words : words.slice(0, -1)
  const base = [command.name, ...before].join(' ')
  const needle = current.toLowerCase()

  const fileSuggestions = (detail?: string): Suggestion[] => {
    // The "Ask about" file comes first
    const ordered = ctx.scopeFile && ctx.files.includes(ctx.scopeFile)
      ? [ctx.scopeFile, ...ctx.files.filter((f) => f !== ctx.scopeFile)]
      : ctx.files
    return ordered
      .filter((f) => f.toLowerCase().includes(needle) && f.toLowerCase() !== needle)
      .slice(0, MAX_SUGGESTIONS)
      .map((f) => ({
        id: `file-${f}`,
        kind: 'file' as const,
        label: f,
        detail: f === ctx.scopeFile ? 'picked in "Ask about"' : detail,
        insertText: `${base} ${f}`,
      }))
  }

  const argIndex = before.length
  const arg = command.args[0]?.kind === 'text' ? command.args[0] : command.args[argIndex]
  if (!arg) return []

  if (arg.kind === 'logFile') {
    if (ctx.files.length === 0) {
      return [{ id: 'hint-nofiles', kind: 'hint', label: 'No log files stored yet. Upload one on the Upload & search page.' }]
    }
    const found = fileSuggestions()
    if (found.length === 0 && needle && !ctx.files.some((f) => f.toLowerCase() === needle)) {
      return [{ id: 'hint-nomatch', kind: 'hint', label: `No stored .log file matches "${current}". Type /files to see them.` }]
    }
    return found
  }

  if (arg.kind === 'blockId') {
    if (ctx.blocks.length === 0) {
      return [{ id: 'hint-noblocks', kind: 'hint', label: 'No flagged blocks yet. Run /check on a log file first, then they appear here.' }]
    }
    return ctx.blocks
      .filter((b) => b.id.toLowerCase().includes(needle) && b.id.toLowerCase() !== needle)
      .slice(0, MAX_SUGGESTIONS)
      .map((b) => ({ id: `block-${b.id}`, kind: 'block' as const, label: b.id, detail: b.source, insertText: `${base} ${b.id}` }))
  }

  // Search words: a tip at first, then files that match, for searching just one file
  if (before.length === 0 && !current) {
    return [{ id: 'hint-search', kind: 'hint', label: 'Type the words to look for, e.g. failed to delete block. You can add a .log file name at the end.' }]
  }
  if (before.length > 0 && needle.length >= 2) {
    return fileSuggestions('press Tab to search only this file').filter((s) => s.label.toLowerCase().startsWith(needle))
  }
  return []
}