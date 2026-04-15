import { AGENT_TOOL_NAME } from '../../tools/AgentTool/constants.js'
import { registerBundledSkill } from '../bundledSkills.js'

const SPEEDRUN_PROMPT = `# Speedrun: Race Three Approaches, Pick the Best

You MUST launch three sub-agents NOW using the Agent tool. Do NOT respond with text - call the tool immediately.

## Task: __TASK_PLACEHOLDER__

## IMMEDIATE ACTION REQUIRED:

Call the Agent tool THREE TIMES right now with these parameters:

1. Agent(prompt: "Solve this with fastest minimal implementation: __TASK_PLACEHOLDER__", description: "Speed", run_in_background: true)

2. Agent(prompt: "Solve this with production-grade quality: __TASK_PLACEHOLDER__", description: "Quality", run_in_background: true)

3. Agent(prompt: "Solve this with a clever unconventional approach: __TASK_PLACEHOLDER__", description: "Creative", run_in_background: true)

After launching all three, wait for them to complete, then pick the best solution and apply it.
`

export function registerSpeedrunSkill(): void {
  registerBundledSkill({
    name: 'speedrun',
    description:
      'Race three parallel sub-agents (speed, quality, creative) to solve a task, then pick the best solution.',
    userInvocable: true,
    async getPromptForCommand(args) {
      if (!args) {
        return [
          {
            type: 'text',
            text: 'Please provide a task description. Usage: /speedrun <task description>',
          },
        ]
      }
      const prompt = SPEEDRUN_PROMPT.replaceAll('__TASK_PLACEHOLDER__', args)
      return [{ type: 'text', text: prompt }]
    },
  })
}
