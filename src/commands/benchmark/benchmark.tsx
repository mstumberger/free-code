import * as React from 'react'
import chalk from 'chalk'
import { getAPIProvider, getProviderDisplayName } from '../../utils/model/providers.js'
import { getMainLoopModel, renderModelName } from '../../utils/model/model.js'
import { getTotalCost } from '../../cost-tracker.js'
import type { LocalJSXCommandCall } from '../../types/command.js'

export const call: LocalJSXCommandCall = async (onDone, _context, _args) => {
  const provider = getAPIProvider()
  const providerName = getProviderDisplayName(provider)
  const model = getMainLoopModel()
  const modelName = renderModelName(model)
  const cost = getTotalCost()
  const uptime = Math.floor(process.uptime())
  const uptimeMin = Math.floor(uptime / 60)
  const uptimeSec = uptime % 60
  const memUsage = process.memoryUsage()
  const heapMB = (memUsage.heapUsed / 1024 / 1024).toFixed(1)
  const rssMB = (memUsage.rss / 1024 / 1024).toFixed(1)

  const lines = [
    '',
    chalk.bold.cyan('╔══════════════════════════════════════════╗'),
    chalk.bold.cyan('║') + chalk.bold('        🏎️  SESSION BENCHMARK            ') + chalk.bold.cyan('║'),
    chalk.bold.cyan('╠══════════════════════════════════════════╣'),
    chalk.bold.cyan('║') + `  Provider:  ${chalk.bold.green(providerName)}`.padEnd(50) + chalk.bold.cyan('║'),
    chalk.bold.cyan('║') + `  Model:     ${chalk.bold.yellow(modelName)}`.padEnd(50) + chalk.bold.cyan('║'),
    chalk.bold.cyan('║') + `  Session $:  ${chalk.bold.white('$' + cost.toFixed(4))}`.padEnd(50) + chalk.bold.cyan('║'),
    chalk.bold.cyan('║') + `  Uptime:    ${chalk.white(`${uptimeMin}m ${uptimeSec}s`)}`.padEnd(50) + chalk.bold.cyan('║'),
    chalk.bold.cyan('║') + `  Heap:      ${chalk.white(heapMB + ' MB')}`.padEnd(50) + chalk.bold.cyan('║'),
    chalk.bold.cyan('║') + `  RSS:       ${chalk.white(rssMB + ' MB')}`.padEnd(50) + chalk.bold.cyan('║'),
    chalk.bold.cyan('║') + `  PID:       ${chalk.dim(String(process.pid))}`.padEnd(50) + chalk.bold.cyan('║'),
    chalk.bold.cyan('║') + `  Node:      ${chalk.dim(process.version)}`.padEnd(50) + chalk.bold.cyan('║'),
    chalk.bold.cyan('╚══════════════════════════════════════════╝'),
    '',
  ]

  onDone(lines.join('\n'), { display: 'system' })
}
