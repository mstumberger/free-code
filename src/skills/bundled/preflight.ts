import { AGENT_TOOL_NAME } from '../../tools/AgentTool/constants.js'
import { registerBundledSkill } from '../bundledSkills.js'

const PREFLIGHT_PROMPT = `# Preflight: Pre-Commit Quality Gate

Run a comprehensive checklist before committing. Catch what CI would catch, locally and instantly.

## Phase 1: Gather Changes

Run \`git diff --staged\` to get staged changes. If nothing is staged, run \`git diff\` for unstaged changes. If still nothing, run \`git diff HEAD~1\` for the last commit.

## Phase 2: Launch Five Check Agents in Parallel

Use the ${AGENT_TOOL_NAME} tool to launch all five agents concurrently. Pass each the full diff.

### Agent 1: Lint & Format Check ✨

"Check the diff for lint and formatting issues:
1. Look for inconsistent indentation (mixing tabs and spaces)
2. Check import ordering against the project's convention
3. Look for trailing whitespace, missing newlines at end of file
4. Check for inconsistent quote style (single vs double)
5. Look for unused imports or variables
6. Check for consistent semicolons (with or without, per project style)
7. If the project has an ESLint/Biome config, note any likely violations

Report each issue with file:line and what's wrong. End with: ✅ PASS or ❌ FAIL"

### Agent 2: Type Safety Check 🛡️

"Check the diff for type safety issues:
1. Look for \`any\` type usage — suggest specific types
2. Find missing null/undefined checks (accessing .property on potentially null values)
3. Spot unsafe type casts (as any, as unknown as T)
4. Check for missing return types on public/exported functions
5. Look for implicit type coercion (== instead of ===, string + number)
6. Find generic types that could be more specific
7. Check error handling: are caught errors properly typed?

Report each issue with file:line and the fix. End with: ✅ PASS or ❌ FAIL"

### Agent 3: Test Coverage Check 🧪

"Check if the changes have adequate test coverage:
1. For each new function/class/module, check if tests exist
2. For modified functions, check if existing tests cover the new behavior
3. Look for edge cases that should be tested but aren't
4. Check if test assertions are meaningful (not just expect(true).toBe(true))
5. Look for test files that need updating due to interface changes
6. Check if error paths are tested

Report each gap with specific test suggestions. End with: ✅ PASS or ❌ FAIL"

### Agent 4: Documentation Check 📝

"Check documentation state:
1. Check if new public APIs/functions have JSDoc/TSDoc comments
2. Check if the README needs updating for new features/changed behavior
3. Check if CHANGELOG has an entry for significant changes
4. Look for outdated comments that reference changed code
5. Check if inline comments explain non-obvious logic

Report each finding. End with: ✅ PASS or ❌ FAIL"

### Agent 5: Git Hygiene Check 🧹

"Check for common git/commit issues:
1. Look for debug code: console.log, console.debug, debugger, print statements
2. Check for accidentally staged files: .env, .env.local, node_modules, dist/, *.log
3. Look for large binary files being committed
4. Check for merge conflict markers (<<<<<<, >>>>>>)
5. Look for commented-out code blocks (more than 3 lines)
6. Check for hardcoded localhost URLs, test credentials, or placeholder values
7. Verify no sensitive files (.pem, .key, credentials.json) are staged

Report each issue with file:line. End with: ✅ PASS or ❌ FAIL"

## Phase 3: Compile Checklist

\`\`\`
╔══════════════════════════════════════════╗
║          ✈️  PREFLIGHT CHECKLIST          ║
╠══════════════════════════════════════════╣
║                                          ║
║  ✨ Lint & Format:    [✅ PASS / ❌ FAIL]  ║
║  🛡️ Type Safety:      [✅ PASS / ❌ FAIL]  ║
║  🧪 Test Coverage:    [✅ PASS / ❌ FAIL]  ║
║  📝 Documentation:    [✅ PASS / ❌ FAIL]  ║
║  🧹 Git Hygiene:      [✅ PASS / ❌ FAIL]  ║
║                                          ║
║  ─────────────────────────────────────── ║
║  Verdict: [READY TO COMMIT ✅ / NOT YET ❌] ║
╚══════════════════════════════════════════╝
\`\`\`

## Phase 4: Auto-Fix

For any ❌ FAIL checks, auto-fix what's safe to fix:
- Remove console.log/debugger statements
- Fix formatting issues
- Add missing type annotations where obvious
- Remove commented-out code

After fixing, re-state the final verdict.
`

export function registerPreflightSkill(): void {
  registerBundledSkill({
    name: 'preflight',
    description:
      'Pre-commit quality gate — catches lint, type, test, doc, and git hygiene issues.',
    whenToUse: 'Use before committing or pushing code to catch common issues that would fail CI or code review.',
    userInvocable: true,
    async getPromptForCommand(args) {
      let prompt = PREFLIGHT_PROMPT
      if (args) {
        prompt += `\n\n## Additional Focus\n\n${args}`
      }
      return [{ type: 'text', text: prompt }]
    },
  })
}
