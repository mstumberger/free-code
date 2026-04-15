import { AGENT_TOOL_NAME } from '../../tools/AgentTool/constants.js'
import { registerBundledSkill } from '../bundledSkills.js'

const GHOST_PROMPT = `# Ghost: Silent Codebase Guardian

Perform a deep security and quality audit of all recent changes.

## Phase 1: Gather Changes

Run \`git diff\` to see unstaged changes. If none, run \`git diff HEAD~1\` to check the last commit. If that's also empty, run \`git diff HEAD~5\` to check the last 5 commits.

## Phase 2: Launch Four Audit Agents in Parallel

Use the ${AGENT_TOOL_NAME} tool to launch all four agents concurrently in a single message. Pass each agent the full diff.

### Agent 1: Security Audit 🔒

Scan all changes for:
- **SQL Injection**: Raw string concatenation in queries, missing parameterization
- **XSS**: Unsanitized user input rendered in HTML/templates, missing escaping
- **Path Traversal**: User-controlled paths without normalization/validation, \`../\` sequences
- **Hardcoded Secrets**: API keys, tokens, passwords, connection strings in code (not .env)
- **Unsafe Deserialization**: JSON.parse on untrusted input without validation, eval(), Function()
- **Command Injection**: Shell command construction with user input, missing shell-quote
- **SSRF**: User-controlled URLs in fetch/http requests without allowlist
- **Prototype Pollution**: Unsafe object merging, __proto__ access
- **Regex DoS**: Complex regex patterns vulnerable to catastrophic backtracking

Rate each finding: 🔴 Critical, 🟡 Warning, 🔵 Info

### Agent 2: Performance Audit ⚡

Scan all changes for:
- **N+1 Queries**: Database/API calls inside loops
- **Missing Indexes**: New query patterns that suggest missing indexes
- **Unbounded Operations**: Loops without limits, recursive calls without depth guards
- **Memory Leaks**: Event listeners not cleaned up, intervals not cleared, growing Maps/Sets/arrays
- **Blocking I/O**: Synchronous file reads, missing await on promises, blocking the event loop
- **Unnecessary Work**: Redundant computations, duplicate API calls, re-rendering triggers
- **Missing Caching**: Repeated expensive operations that could be memoized
- **Large Payload**: Fetching entire collections when only a subset is needed

Rate each finding: 🔴 Critical, 🟡 Warning, 🔵 Info

### Agent 3: Breaking Changes Audit 💥

Scan all changes for:
- **Removed Public APIs**: Exported functions/classes/types that were removed or renamed
- **Changed Signatures**: Modified function parameters, return types, or behavior
- **Interface Changes**: Modified interface/type definitions that consumers depend on
- **Default Value Changes**: Changed defaults that alter behavior for existing callers
- **Environment Changes**: New required env vars, changed config format
- **Database Schema**: Incompatible schema changes without migration

Rate each finding: 🔴 Critical, 🟡 Warning, 🔵 Info

### Agent 4: Dependency Audit 📦

Check for:
- **Known CVEs**: Search for known vulnerabilities in any new/updated dependencies
- **Deprecated Packages**: Dependencies marked deprecated on npm
- **Version Conflicts**: Incompatible peer dependencies, duplicate packages
- **License Issues**: New dependencies with restrictive licenses (GPL in MIT projects)
- **Abandoned Packages**: Dependencies with no updates in 2+ years, low download counts
- **Size Bloat**: New dependencies that are unusually large for what they provide

Rate each finding: 🔴 Critical, 🟡 Warning, 🔵 Info

## Phase 3: Aggregate & Report

Compile all findings into a report:

\`\`\`
═══════════════════════════════════════════
  👻 GHOST SCAN REPORT
═══════════════════════════════════════════

🔒 Security:     X findings (Y critical)
⚡ Performance:  X findings (Y critical)
💥 Breaking:     X findings (Y critical)
📦 Dependencies: X findings (Y critical)

───────────────────────────────────────────
[Detailed findings listed by severity]
───────────────────────────────────────────

Overall Risk Level: [LOW / MEDIUM / HIGH / CRITICAL]
\`\`\`

## Phase 4: Auto-Fix Critical Issues

For any 🔴 Critical findings that can be safely auto-fixed:
1. Fix the issue
2. Explain what was changed and why
3. Verify the fix doesn't introduce new issues

For findings that can't be auto-fixed, provide specific remediation steps.
`

export function registerGhostSkill(): void {
  registerBundledSkill({
    name: 'ghost',
    description:
      'Deep security, performance, and quality audit of recent code changes.',
    whenToUse: 'Use when the user wants a security and quality audit of their recent changes, or before committing/pushing code.',
    userInvocable: true,
    async getPromptForCommand(args) {
      let prompt = GHOST_PROMPT
      if (args) {
        prompt += `\n\n## Additional Focus\n\nPay special attention to: ${args}`
      }
      return [{ type: 'text', text: prompt }]
    },
  })
}
