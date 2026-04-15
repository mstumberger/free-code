import { AGENT_TOOL_NAME } from '../../tools/AgentTool/constants.js'
import { registerBundledSkill } from '../bundledSkills.js'

const RESCUE_PROMPT = `# Rescue: Emergency Recovery Mode

Something is broken. Diagnose the problem and present recovery options.

⚠️ IMPORTANT: You will NOT execute any destructive git operations (reset --hard, checkout ., clean -f, branch -D, push --force) without the user's EXPLICIT confirmation. Present options first, then wait for approval.

## Phase 1: Triage (Parallel Agents)

Use the ${AGENT_TOOL_NAME} tool to launch three agents concurrently:

**Agent 1 — Diagnosis:**
"Investigate the current state of the codebase:
1. Run \`git status\` to see the working tree state
2. Run \`git diff --stat\` to see a summary of changes
3. Run \`git log --oneline -10\` to see recent commits
4. Check for merge conflicts: \`git ls-files -u\`
5. Look for common indicators of what went wrong:
   - Partial merges
   - Reverted commits that were re-reverted
   - Files that shouldn't have been modified
   - Uncommitted changes mixed with bad commits
Report: What happened, when it happened, what's affected."

**Agent 2 — Recovery Points:**
"Examine the git history for safe recovery points:
1. Run \`git reflog -20\` to see recent HEAD movements
2. Run \`git stash list\` to check for stashed changes
3. Run \`git branch -a\` to see available branches
4. For each recent reflog entry, note what state the code was in
5. Identify the last known good state (most recent point where things worked)
Report: Available recovery points with timestamps and descriptions."

**Agent 3 — Error Analysis:**
"Try to build and test the current code:
1. Check for a build command in package.json scripts (build, compile, tsc)
2. Run the build command and capture errors
3. Check for a test command and run it, capture failures
4. Look for TypeScript errors: check if \`tsc --noEmit\` works
5. Check for linting errors if a lint command exists
Report: Exact errors, which files are involved, and error patterns."

## Phase 2: Present Recovery Options

Based on all three agents' findings, present exactly three options:

### Option A: Surgical Fix 🔧
"Fix just the broken parts while keeping all current changes."
- List specific files/lines that need fixing
- Estimated complexity: Low/Medium/High
- Risk: what could go wrong

### Option B: Partial Rollback ⏪
"Revert specific bad commits while preserving good changes."
- List which commits to revert
- List which changes are preserved
- Show the git commands that would be run
- Risk: what could go wrong

### Option C: Nuclear Option ☢️
"Full reset to last known good state, then cherry-pick the good parts."
- Show the target commit/state
- List changes that would be lost
- List changes that would be cherry-picked back
- Show the exact git commands
- Risk: what could be permanently lost

## Phase 3: Recommend & Wait

State your recommendation with reasoning:
"**Recommended: Option [A/B/C]** because [reason]."

Then say: "Which option would you like me to execute? Type A, B, or C (or describe a different approach)."

Wait for user input before executing anything.

## Phase 4: Execute

After user confirms:
1. Execute the chosen recovery plan step by step
2. After each step, verify the state is correct
3. If something goes wrong during recovery, STOP and report
4. After successful recovery, run the build/tests to confirm everything works
5. Summarize what was done and the current state
`

export function registerRescueSkill(): void {
  registerBundledSkill({
    name: 'rescue',
    description:
      'Emergency recovery when builds are broken, tests fail, or the codebase is in a bad state.',
    whenToUse: 'Use when builds are failing, tests are broken, or the codebase is in a bad state and the user needs help recovering.',
    userInvocable: true,
    async getPromptForCommand(args) {
      let prompt = RESCUE_PROMPT
      if (args) {
        prompt += `\n\n## User's Description of the Problem\n\n${args}`
      } else {
        prompt += `\n\n## Note\n\nThe user didn't describe the problem. Start with Phase 1 to diagnose what's wrong.`
      }
      return [{ type: 'text', text: prompt }]
    },
  })
}
