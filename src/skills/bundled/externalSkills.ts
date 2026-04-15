/**
 * External Skills Management
 *
 * Install, update, list, and uninstall external skill repositories.
 */

import type { ContentBlockParam } from '@anthropic-ai/sdk/resources/index.mjs'
import type { BundledSkillDefinition } from '../bundledSkills.js'
import { registerBundledSkill } from '../bundledSkills.js'
import {
  getAvailableRepos,
  getInstalledRepos,
  getRepoById,
  installRepo,
  installDefaultRepos,
  uninstallRepo,
  type ExternalSkillRepo,
} from '../externalSkills.js'

/** Format a repo for display */
function formatRepo(repo: ExternalSkillRepo, installed: boolean): string {
  const status = installed ? '✓' : '✗'
  const defaultMark = repo.default ? ' (default)' : ''
  const pluginMark = repo.isPlugin ? ' [Plugin]' : ''
  return `${status} ${repo.name}${pluginMark}${defaultMark}
  ID: ${repo.id}
  URL: ${repo.url}
  ${repo.description}`
}

/** Get prompt for /external-skills command */
async function getExternalSkillsPrompt(
  args: string,
): Promise<ContentBlockParam[]> {
  const subcommand = args.trim().split(/\s+/)[0] || 'list'
  const restArgs = args.trim().substring(subcommand.length).trim()

  switch (subcommand) {
    case 'list':
    case 'ls':
      return listSkills()
    case 'install':
      return installSkill(restArgs)
    case 'update':
      return updateSkill(restArgs)
    case 'uninstall':
      return uninstallSkill(restArgs)
    case 'install-default':
      return installDefaults()
    default:
      return Promise.resolve(showHelp())
  }
}

function showHelp(): ContentBlockParam[] {
  const pluginRepos = getAvailableRepos().filter(r => r.isPlugin)
  const skillRepos = getAvailableRepos().filter(r => !r.isPlugin)

  let helpText = `# External Skills Management

Manage external skill repositories and plugins that extend the built-in capabilities.

## Commands

### /external-skills list (or ls)
List all available and installed external repositories.

### /external-skills install <repo-id>
Install an external repository.
Run without arguments to see available repositories.

### /external-skills update [repo-id]
Update an installed repository to the latest version.

### /external-skills uninstall <repo-id>
Remove an installed repository.

### /external-skills install-default
Install all default repositories.

## Using Plugins

Repositories marked as **Plugin** require additional setup:

\`\`\`bash
# Install the repository first
./cli-dev /external-skills install mempalace

# Then use with --plugin-dir flag
./cli-dev --plugin-dir ~/.claude/external-skills/repos/mempalace

# Or set in config:
echo '{"pluginDirs": ["~/.claude/external-skills/repos/mempalace"]}' >> ~/.claude/settings.json
\`\`\`

## Available Repositories

### Skill Collections
${skillRepos.map(r => `- **${r.id}**: ${r.name} - ${r.description}`).join('\n')}

### Plugins (require --plugin-dir)
${pluginRepos.map(r => `- **${r.id}**: ${r.name} - ${r.description}`).join('\n')}

## Installation Directory

External repositories are cloned to:
~/.claude/external-skills/repos/

Skills from skill collections are automatically loaded. Plugins must be enabled via --plugin-dir or settings.json.`

  return [{ type: 'text', text: helpText }]
}

async function listSkills(): Promise<ContentBlockParam[]> {
  const available = getAvailableRepos()
  const installed = await getInstalledRepos()
  const installedSet = new Set(installed)

  let output = '# External Skills\n\n'

  for (const repo of available) {
    const isInstalled = installedSet.has(repo.id)
    output += formatRepo(repo, isInstalled) + '\n\n'
  }

  if (installed.length === 0) {
    output += '\nNo external skills are currently installed.\n'
    output += 'Run `/external-skills install-default` to install recommended skills.\n'
  }

  return [{ type: 'text', text: output }]
}

async function installSkill(args: string): Promise<ContentBlockParam[]> {
  if (!args) {
    const available = getAvailableRepos()
    return [{
      type: 'text',
      text: `# Install External Skill

Specify a repository ID to install:

${available.map(r => `- **${r.id}**: ${r.name} - ${r.description}`).join('\n\n')}

Usage: \`/external-skills install <repo-id>\``,
    }]
  }

  const repo = getRepoById(args)
  if (!repo) {
    return [{
      type: 'text',
      text: `Error: Repository "${args}" not found.

Run \`/external-skills list\` to see available repositories.`,
    }]
  }

  const result = await installRepo(repo)
  return [{
    type: 'text',
    text: result.success
      ? `✓ ${result.message}\n\nSkills from this repo are now available.`
      : `✗ ${result.message}`,
  }]
}

async function updateSkill(args: string): Promise<ContentBlockParam[]> {
  let reposToUpdate: ExternalSkillRepo[] = []

  if (!args) {
    // Update all installed
    const installed = await getInstalledRepos()
    reposToUpdate = installed
      .map(id => getRepoById(id))
      .filter((r): r is ExternalSkillRepo => r !== undefined)
  } else {
    const repo = getRepoById(args)
    if (!repo) {
      return [{
        type: 'text',
        text: `Error: Repository "${args}" not found.

Run \`/external-skills list\` to see available repositories.`,
      }]
    }
    reposToUpdate = [repo]
  }

  if (reposToUpdate.length === 0) {
    return [{
      type: 'text',
      text: 'No external skills are currently installed to update.',
    }]
  }

  const results = await Promise.all(
    reposToUpdate.map(repo => installRepo(repo))
  )

  const successes = results.filter(r => r.success)
  const failures = results.filter(r => !r.success)

  let output = '# Update Results\n\n'
  if (successes.length > 0) {
    output += `✓ Updated ${successes.length} repository(ies):\n`
    output += successes.map(r => `  - ${r.message}`).join('\n') + '\n\n'
  }
  if (failures.length > 0) {
    output += `✗ Failed to update ${failures.length} repository(ies):\n`
    output += failures.map(r => `  - ${r.message}`).join('\n') + '\n\n'
  }

  return [{ type: 'text', text: output }]
}

async function uninstallSkill(args: string): Promise<ContentBlockParam[]> {
  if (!args) {
    return [{
      type: 'text',
      text: 'Usage: `/external-skills uninstall <repo-id>`\n\nRun `/external-skills list` to see installed repositories.',
    }]
  }

  const installed = await getInstalledRepos()
  if (!installed.includes(args)) {
    return [{
      type: 'text',
      text: `Error: Repository "${args}" is not installed.

Run \`/external-skills list\` to see installed repositories.`,
    }]
  }

  const result = await uninstallRepo(args)
  return [{
    type: 'text',
    text: result.success
      ? `✓ ${result.message}`
      : `✗ ${result.message}`,
  }]
}

async function installDefaults(): Promise<ContentBlockParam[]> {
  await installDefaultRepos()
  return [{
    type: 'text',
    text: 'Installing default external skill repositories...\n\nThis may take a moment. Skills will be available shortly.',
  }]
}

export const externalSkillsDefinition: BundledSkillDefinition = {
  name: 'external-skills',
  description: 'Manage external skill repositories (install, update, list, uninstall)',
  aliases: ['ext-skills', 'skills-ext'],
  argumentHint: '[list|install|update|uninstall|install-default] [args]',
  whenToUse: 'Want to browse, install, or update external skill collections from the community',
  getPromptForCommand: getExternalSkillsPrompt,
}

/** Register the external skills management skill */
export function registerExternalSkillsSkill(): void {
  registerBundledSkill(externalSkillsDefinition)
}
