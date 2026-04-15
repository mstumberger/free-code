/**
 * External Skills Configuration
 *
 * Manages external skill repositories that can be cloned and installed.
 * These are community-maintained skill collections that extend the built-in skills.
 */

import { existsSync } from 'fs'
import { mkdir, readdir, readFile } from 'fs/promises'
import { join } from 'path'
import { execSync } from 'child_process'
import { getClaudeConfigHomeDir } from '../utils/envUtils.js'

export interface ExternalSkillRepo {
  /** Unique identifier for this repo */
  id: string
  /** Git repository URL */
  url: string
  /** Human-readable name */
  name: string
  /** Description of what skills this repo provides */
  description: string
  /** Subdirectory within the repo that contains skills (if applicable) */
  skillsPath?: string
  /** Whether this repo is installed by default */
  default?: boolean
  /** Whether this is a plugin (has .claude-plugin/plugin.json) */
  isPlugin?: boolean
}

/**
 * Default external skill repositories.
 * These are well-maintained community skill collections.
 */
export const DEFAULT_EXTERNAL_REPOS: ExternalSkillRepo[] = [
  {
    id: 'andrej-karpathy-skills',
    url: 'https://github.com/forrestchang/andrej-karpathy-skills.git',
    name: 'Andrej Karpathy Skills',
    description: 'LLM and neural network skills inspired by Andrej Karpathy\'s teachings. Includes karpathy-guidelines skill for neural network debugging and best practices.',
    skillsPath: 'skills',
    default: true,
  },
  {
    id: 'claude-meta-skill',
    url: 'https://github.com/YYH211/Claude-meta-skill.git',
    name: 'Claude Meta Skills',
    description: 'Meta-level skills for improving AI interactions and prompt engineering. Skills: create-skill-file, prompt-optimize, dry-refactoring, daily-ai-news, deep-reading-analyst, frontend-design, local-diff-review, mcp-builder, planning-with-files.',
    default: true,
  },
  {
    id: 'mempalace',
    url: 'https://github.com/MemPalace/mempalace.git',
    name: 'Mempalace',
    description: 'Memory palace and knowledge management plugin for Claude Code. Requires: pip install mempalace. Use with --plugin-dir to enable full functionality.',
    skillsPath: '.claude-plugin/skills',
    isPlugin: true,
    default: false, // Disabled by default - requires Python dependencies
  },
]

/** Directory where external skill repos are cloned */
export function getExternalSkillsRoot(): string {
  const configHome = getClaudeConfigHomeDir()
  return join(configHome, 'external-skills')
}

/** Get the installation directory for a specific repo */
export function getRepoInstallDir(repoId: string): string {
  return join(getExternalSkillsRoot(), 'repos', repoId)
}

/** Get the skills directory for a specific repo */
export function getRepoSkillsDir(repo: ExternalSkillRepo): string {
  const installDir = getRepoInstallDir(repo.id)
  return repo.skillsPath ? join(installDir, repo.skillsPath) : installDir
}

/**
 * Check if a repo is currently installed
 */
export async function isRepoInstalled(repoId: string): Promise<boolean> {
  const dir = getRepoInstallDir(repoId)
  return existsSync(join(dir, '.git'))
}

/**
 * Get list of currently installed repos
 */
export async function getInstalledRepos(): Promise<string[]> {
  const reposDir = join(getExternalSkillsRoot(), 'repos')
  if (!existsSync(reposDir)) return []

  const entries = await readdir(reposDir, { withFileTypes: true })
  return entries
    .filter(e => e.isDirectory() && existsSync(join(reposDir, e.name, '.git')))
    .map(e => e.name)
}

/**
 * Clone or update an external skill repository
 */
export async function installRepo(repo: ExternalSkillRepo): Promise<{ success: boolean; message: string }> {
  const installDir = getRepoInstallDir(repo.id)

  try {
    // Ensure parent directory exists
    await mkdir(getExternalSkillsRoot(), { recursive: true })

    // Environment to prevent credential prompts for public repos
    const gitEnv = {
      ...process.env,
      GIT_TERMINAL_PROMPT: '0', // Disable interactive prompts
      GIT_ASKPASS: 'true', // Disable SSH askpass helpers (ksshaskpass, etc.)
    }

    if (await isRepoInstalled(repo.id)) {
      // Update existing repo
      execSync(`git -C "${installDir}" pull --ff-only origin main`, {
        stdio: 'pipe',
        timeout: 30000,
        env: gitEnv,
      })
      return { success: true, message: `Updated ${repo.name}` }
    } else {
      // Clone new repo - try https first for public repos (no auth needed)
      // Add --no-single-branch to get all branches in case default branch isn't 'main'
      execSync(`git clone --depth 1 --no-single-branch "${repo.url}" "${installDir}"`, {
        stdio: 'pipe',
        timeout: 60000,
        env: gitEnv,
      })
      return { success: true, message: `Installed ${repo.name}` }
    }
  } catch (error) {
    return {
      success: false,
      message: `Failed to install ${repo.name}: ${error instanceof Error ? error.message : String(error)}`,
    }
  }
}

/**
 * Uninstall an external skill repository
 */
export async function uninstallRepo(repoId: string): Promise<{ success: boolean; message: string }> {
  const installDir = getRepoInstallDir(repoId)

  if (!existsSync(installDir)) {
    return { success: false, message: `Repo ${repoId} is not installed` }
  }

  try {
    execSync(`rm -rf "${installDir}"`, { stdio: 'pipe' })
    return { success: true, message: `Uninstalled ${repoId}` }
  } catch (error) {
    return {
      success: false,
      message: `Failed to uninstall ${repoId}: ${error instanceof Error ? error.message : String(error)}`,
    }
  }
}

/**
 * Install all default repos
 */
export async function installDefaultRepos(): Promise<void> {
  for (const repo of DEFAULT_EXTERNAL_REPOS) {
    if (repo.default) {
      await installRepo(repo)
    }
  }
}

/**
 * Get all available repos (default + any user-configured ones)
 */
export function getAvailableRepos(): ExternalSkillRepo[] {
  // TODO: Load user-configured repos from settings
  return DEFAULT_EXTERNAL_REPOS
}

/**
 * Get repo by ID
 */
export function getRepoById(id: string): ExternalSkillRepo | undefined {
  return DEFAULT_EXTERNAL_REPOS.find(r => r.id === id)
}

/**
 * Check if default external skills should be installed.
 * Returns true if no external skills are installed and it's the first run.
 */
export async function shouldInstallDefaultSkills(): Promise<boolean> {
  const installed = await getInstalledRepos()
  return installed.length === 0
}

/**
 * Ensure default external skills are installed.
 * This is a no-op if they're already installed.
 */
export async function ensureDefaultSkillsInstalled(): Promise<void> {
  const installed = await getInstalledRepos()
  const defaultRepos = DEFAULT_EXTERNAL_REPOS.filter(r => r.default === true)

  // Install only the default repos that aren't already installed
  for (const repo of defaultRepos) {
    if (!installed.includes(repo.id)) {
      await installRepo(repo)
    }
  }
}
