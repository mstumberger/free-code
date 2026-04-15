import chalk from 'chalk'
import * as React from 'react'
import { Box, Text } from '../../ink.js'
import { ModelPicker } from '../../components/ModelPicker.js'
import { Select } from '../../components/CustomSelect/index.js'
import type { LocalJSXCommandCall } from '../../types/command.js'
import {
  getFreeCodeConfig,
  saveFreeCodeConfig,
} from '../../utils/freeCodeConfig.js'
import { ROLE_DESCRIPTIONS } from './index.js'

// ── Role definitions ──────────────────────────────────────────────────

const ROLES = [
  'plan',
  'explore',
  'small_fast',
  'review',
  'skill',
  'advisor',
  'permission_check',
] as const

// ── State machine ─────────────────────────────────────────────────────

type Screen = 'roles' | 'models'

// ── Role Picker ───────────────────────────────────────────────────────

function RolePicker({
  onSelect,
  onCancel,
}: {
  onSelect: (role: string) => void
  onCancel: () => void
}): React.ReactNode {
  const config = getFreeCodeConfig()
  const skillModelMap = config.skillModelMap ?? {}

  const options = [
    ...ROLES.map(role => ({
      label: `${role}  ${chalk.dim(skillModelMap[role] ? `→ ${skillModelMap[role]}` : '→ default')}`,
      value: role,
      description: ROLE_DESCRIPTIONS[role] ?? '',
    })),
    {
      label: chalk.yellow('Clear all role mappings'),
      value: '__clear__',
      description: 'Reset all roles to use the default model',
    },
  ]

  return (
    <Box flexDirection="column">
      <Text bold>Set model for which role?</Text>
      <Select
        options={options}
        onChange={value => {
          if (value === '__clear__') {
            saveFreeCodeConfig(c => ({
              ...c,
              skillModelMap: {},
            }))
            onCancel()
          } else {
            onSelect(value)
          }
        }}
        onCancel={onCancel}
        visibleOptionCount={10}
      />
    </Box>
  )
}

// ── Model Picker for a specific role ──────────────────────────────────

function RoleModelPicker({
  role,
  onDone,
  onCancel,
}: {
  role: string
  onDone: (message: string) => void
  onCancel: () => void
}): React.ReactNode {
  const config = getFreeCodeConfig()
  const currentModel = config.skillModelMap?.[role] ?? null

  return (
    <ModelPicker
      initial={currentModel}
      onSelect={(model, _effort) => {
        if (model) {
          saveFreeCodeConfig(c => ({
            ...c,
            skillModelMap: { ...c.skillModelMap, [role]: model },
          }))
          onDone(
            `${chalk.bold(role)} will use ${chalk.bold(model)}`,
          )
        } else {
          // Model set to null — remove the role mapping
          saveFreeCodeConfig(c => {
            const updated = { ...c.skillModelMap }
            delete updated[role]
            return { ...c, skillModelMap: updated }
          })
          onDone(`${chalk.bold(role)} reset to default`)
        }
      }}
      onCancel={onCancel}
      headerText={`Pick model for ${role}`}
      isStandaloneCommand
    />
  )
}

// ── Direct set from args ──────────────────────────────────────────────

function DirectSetAndClose({
  role,
  model,
  onDone,
}: {
  role: string
  model: string
  onDone: (message: string) => void
}): React.ReactNode {
  React.useEffect(() => {
    saveFreeCodeConfig(c => ({
      ...c,
      skillModelMap: { ...c.skillModelMap, [role]: model },
    }))
    onDone(`${chalk.bold(role)} will use ${chalk.bold(model)}`)
  }, [role, model, onDone])
  return null
}

// ── Main command ──────────────────────────────────────────────────────

export const call: LocalJSXCommandCall = async (onDone, _context, args) => {
  const parts = args?.trim().split(/\s+/) ?? []

  // /model-role plan gpt-5-mini → set directly
  if (parts.length >= 2) {
    const role = parts[0]!
    const model = parts.slice(1).join(' ')
    return (
      <DirectSetAndClose role={role} model={model} onDone={onDone} />
    )
  }

  // /model-role plan → pick model for that role
  if (parts.length === 1) {
    const role = parts[0]!
    return (
      <RoleModelPicker
        role={role}
        onDone={onDone}
        onCancel={() => onDone('Cancelled')}
      />
    )
  }

  // /model-role → interactive role picker
  return <ModelRoleFlow onDone={onDone} />
}

// ── Interactive flow: role picker → model picker ──────────────────────

function ModelRoleFlow({
  onDone,
}: {
  onDone: (message: string) => void
}): React.ReactNode {
  const [screen, setScreen] = React.useState<Screen>('roles')
  const [selectedRole, setSelectedRole] = React.useState<string | null>(null)

  if (screen === 'models' && selectedRole) {
    return (
      <RoleModelPicker
        role={selectedRole}
        onDone={onDone}
        onCancel={() => setScreen('roles')}
      />
    )
  }

  return (
    <RolePicker
      onSelect={role => {
        setSelectedRole(role)
        setScreen('models')
      }}
      onCancel={() => onDone('Cancelled')}
    />
  )
}
