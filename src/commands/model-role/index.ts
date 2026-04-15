import type { Command } from '../../commands.js'

const ROLE_DESCRIPTIONS: Record<string, string> = {
  plan: 'Planning agent',
  explore: 'Codebase exploration',
  small_fast: 'Quick subtasks',
  review: 'Code review',
  skill: 'Skill execution',
  advisor: 'Advisor tasks',
  permission_check: 'Permission classification',
}

export default {
  type: 'local-jsx',
  name: 'model-role',
  get description() {
    const parts = Object.entries(ROLE_DESCRIPTIONS).map(
      ([role, desc]) => `  ${role} — ${desc}`,
    )
    return `Set models per role (plan, explore, etc.)\n${parts.join('\n')}`
  },
  argumentHint: '[role] [model]',
  load: () => import('./model-role.js'),
} satisfies Command

export { ROLE_DESCRIPTIONS }
