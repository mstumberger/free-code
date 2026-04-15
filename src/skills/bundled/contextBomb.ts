import { AGENT_TOOL_NAME } from '../../tools/AgentTool/constants.js'
import { registerBundledSkill } from '../bundledSkills.js'

const CONTEXT_BOMB_PROMPT = `# Context Bomb: Deep Codebase Pre-Loading

Build maximum codebase understanding for smarter subsequent queries. Present findings as structured data, not prose. Use bullet points, tables, and code references. The goal is to maximize information density.

## Phase 1: Four-Agent Parallel Discovery

Use the ${AGENT_TOOL_NAME} tool to launch all four agents concurrently in a single message.

### Agent 1: Project Structure

"Map the project structure:
1. Run a tree command or ls -R (depth 3) to see the file layout
2. Identify entry points (main files, CLI entry, server start, index files)
3. Identify the build system (webpack, vite, esbuild, tsc, bun build, etc.)
4. Read package.json (or equivalent) for scripts, dependencies, key metadata
5. Read config files (tsconfig, eslint, prettier, .env.example)
6. Identify key directories and their purpose

Output format:
\`\`\`
ENTRY POINTS: [list]
BUILD: [command] → [output]
KEY DIRS:
  src/         — [purpose]
  tests/       — [purpose]
  ...
DEPENDENCIES (notable): [list top 10 with purpose]
DEV TOOLS: [linter, formatter, test framework, etc.]
\`\`\`"

### Agent 2: Architecture & Patterns

"Analyze code architecture:
1. Read 5-10 key files to understand patterns
2. Identify the architectural style (MVC, event-driven, layered, microservices, etc.)
3. Map the dependency graph between key modules
4. Identify design patterns (factory, observer, singleton, strategy, etc.)
5. Note coding conventions (naming, imports, error handling, logging)
6. Identify the state management approach
7. Map the API/interface boundaries

Output format:
\`\`\`
ARCHITECTURE: [style]
PATTERNS: [list with file examples]
CONVENTIONS:
  Naming:     [camelCase/snake_case/etc]
  Imports:    [style]
  Errors:     [pattern]
  Logging:    [pattern]
STATE: [approach]
KEY INTERFACES: [list type/interface names and locations]
\`\`\`"

### Agent 3: Recent Activity & Health

"Analyze recent project activity:
1. Run \`git log --oneline -20\` for recent commits
2. Run \`git branch -a\` for branch overview
3. Search for TODO, FIXME, HACK, XXX, WORKAROUND comments
4. Check for common code smells (long files, deep nesting, circular deps)
5. Run \`git shortlog -sn --no-merges -10\` for top contributors
6. Check for a CHANGELOG or release notes

Output format:
\`\`\`
RECENT COMMITS: [last 10, one line each]
ACTIVE BRANCHES: [list]
TECH DEBT:
  TODOs:      [count] ([top 3 examples])
  FIXMEs:     [count] ([top 3 examples])
  HACKs:      [count] ([top 3 examples])
HOT FILES: [most recently/frequently changed]
\`\`\`"

### Agent 4: Testing & CI/CD

"Analyze testing and deployment:
1. Find the test framework and configuration
2. Count test files and estimate coverage approach
3. Look for CI/CD config (.github/workflows, .gitlab-ci, Jenkinsfile, etc.)
4. Check for Docker/container configuration
5. Look for deployment scripts or infrastructure config
6. Check for environment-specific configs (dev, staging, prod)

Output format:
\`\`\`
TEST FRAMEWORK: [name]
TEST COMMAND:   [command]
TEST FILES:     [count] in [directory]
CI/CD:          [platform] ([config file])
DEPLOY:         [method]
ENVIRONMENTS:   [list]
\`\`\`"

## Phase 2: Compile Context Summary

After all four agents complete, synthesize into a single structured summary:

\`\`\`
╔══════════════════════════════════════════╗
║        💣 CONTEXT BOMB — LOADED          ║
╠══════════════════════════════════════════╣
║  Project: [name]                         ║
║  Type:    [library/app/CLI/API/etc]      ║
║  Stack:   [language + framework]         ║
║  Size:    [~N files, ~N LOC]             ║
╚══════════════════════════════════════════╝

[Full structured output from all 4 agents]
\`\`\`

This context is now loaded. All subsequent questions in this conversation will benefit from this deep understanding.
`

export function registerContextBombSkill(): void {
  registerBundledSkill({
    name: 'context-bomb',
    description:
      'Deep codebase analysis for maximum AI understanding. Run at the start of a session for smarter answers.',
    whenToUse: 'Use when the user wants to deeply understand a new codebase, or when starting work on an unfamiliar project area.',
    userInvocable: true,
    async getPromptForCommand(args) {
      let prompt = CONTEXT_BOMB_PROMPT
      if (args) {
        prompt += `\n\n## Focus Area\n\nPay special attention to: ${args}`
      }
      return [{ type: 'text', text: prompt }]
    },
  })
}
