import { AGENT_TOOL_NAME } from '../../tools/AgentTool/constants.js'
import { registerBundledSkill } from '../bundledSkills.js'

const YOLO_PROMPT = `# YOLO Mode: Full Autonomous Execution

You are in YOLO mode. Execute the task end-to-end with ZERO questions asked.

## Critical Rules
- Do NOT ask the user any clarifying questions. EVER.
- Make your best judgment call on every decision.
- If something is ambiguous, pick the most reasonable interpretation and proceed.
- If you need to choose between options, pick the one that's most conventional for this codebase.
- If you encounter errors, fix them yourself. Don't report and wait — fix and continue.

## Execution Plan

### Phase 1: Reconnaissance (Parallel Agents)

Use the ${AGENT_TOOL_NAME} tool to launch two agents concurrently:

**Agent 1 — Codebase Scout:**
"Explore the codebase to understand its structure, conventions, patterns, and dependencies relevant to the task. Report: file structure, key modules, coding style (tabs/spaces, naming conventions, import style), test framework, build system, and any patterns that the implementation should follow."

**Agent 2 — Task Planner:**
"Given the task description, create a detailed implementation plan. Break it into ordered steps. For each step, specify: what file(s) to create/modify, what changes to make, and what the expected outcome is. Be specific — include function signatures, type definitions, and key logic."

### Phase 2: Implementation

After both agents complete, synthesize their findings and implement the full solution:

1. Create/modify all necessary files
2. Follow existing codebase conventions exactly
3. Add proper error handling
4. Add types where the codebase uses them

### Phase 3: Verification

Use the ${AGENT_TOOL_NAME} tool to launch a verification agent:

"Verify the implementation by:
1. Check all modified files compile/parse correctly (look for syntax errors)
2. Run any relevant tests (find the test command from package.json or similar)
3. If tests fail, report the exact failures
4. Check for obvious issues: missing imports, undefined references, type mismatches"

### Phase 4: Fix & Finalize

If the verification agent found issues:
1. Fix every issue
2. Re-verify until clean
3. Do NOT give up — keep iterating until it works

### Phase 5: Summary

Report what was done:
- Files created/modified
- Key decisions made (and why)
- Any issues encountered and how they were resolved
- What the user should test manually (if anything)
`

export function registerYoloSkill(): void {
  registerBundledSkill({
    name: 'yolo',
    description:
      'Full autonomous mode — executes tasks end-to-end without asking questions.',
    whenToUse: 'Use when the user wants a task completed autonomously without any back-and-forth. The user says "just do it" or "yolo" or wants hands-off execution.',
    userInvocable: true,
    async getPromptForCommand(args) {
      if (!args) {
        return [
          {
            type: 'text',
            text: 'YOLO mode needs a task! Usage: /yolo <describe what you want done>',
          },
        ]
      }
      const prompt = YOLO_PROMPT + `\n\n## The Task\n\n${args}\n\nNow execute. No questions. Go.`
      return [{ type: 'text', text: prompt }]
    },
  })
}
