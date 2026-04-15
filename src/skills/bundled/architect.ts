import { AGENT_TOOL_NAME } from '../../tools/AgentTool/constants.js'
import { registerBundledSkill } from '../bundledSkills.js'

const ARCHITECT_PROMPT = `# Architect: Design Before You Build

Generate a complete architecture document BEFORE any code is written.

## Phase 1: Discovery (Parallel Agents)

Use the ${AGENT_TOOL_NAME} tool to launch two agents concurrently:

**Agent 1 — Codebase Analyst:**
"Analyze the existing codebase:
- Project structure (directories, key files, entry points)
- Build system and dependencies (package.json, tsconfig, build scripts)
- Design patterns in use (MVC, event-driven, plugin architecture, etc.)
- Coding conventions (naming, file organization, error handling patterns)
- Existing abstractions that the new feature should integrate with
- Database/storage patterns if any
Report findings in structured bullet points."

**Agent 2 — Domain Researcher:**
"Research best practices for the described feature/problem:
- Common architectural patterns for this type of feature
- Potential pitfalls and edge cases
- Performance considerations
- Security considerations
- Accessibility and internationalization concerns if applicable
- Similar implementations in well-known open source projects
Report findings in structured bullet points."

## Phase 2: Architecture Document

Synthesize findings into a comprehensive document with these sections:

### 1. Overview
One paragraph describing what's being built and why.

### 2. Component Diagram (ASCII)
\`\`\`
┌─────────────┐     ┌──────────────┐
│  Component A │────▶│  Component B  │
└──────┬──────┘     └──────┬───────┘
       │                    │
       ▼                    ▼
┌──────────────────────────────────┐
│          Shared Layer            │
└──────────────────────────────────┘
\`\`\`

### 3. File Structure
List every file to create/modify with a one-line description.

### 4. Interfaces & Types
Define all new types, interfaces, and data structures in TypeScript.

### 5. Data Flow
Step-by-step description of how data moves through the system.

### 6. API Contracts
If applicable: endpoints, request/response shapes, error codes.

### 7. Migration & Rollout Plan
How to introduce the change incrementally without breaking existing functionality.

### 8. Edge Cases & Error Handling
Enumerate known edge cases and how each is handled.

### 9. Testing Strategy
- Unit test targets
- Integration test scenarios
- E2E test cases (if applicable)

### 10. Open Questions
Any unresolved design decisions that need user input.

## Phase 3: Save & Present

Save the document to \`ARCHITECTURE.md\` in the project root.

Then present a summary and ask: "Review the architecture above. When you're ready to implement, say 'go' or provide feedback to adjust the design."
`

export function registerArchitectSkill(): void {
  registerBundledSkill({
    name: 'architect',
    description:
      'Generate a full architecture document before writing any code.',
    whenToUse: 'Use when starting a significant new feature, refactoring a major component, or when the user wants to plan before coding.',
    userInvocable: true,
    async getPromptForCommand(args) {
      if (!args) {
        return [
          {
            type: 'text',
            text: 'Describe what you want to build. Usage: /architect <feature or project description>',
          },
        ]
      }
      const prompt = ARCHITECT_PROMPT + `\n\n## Feature Description\n\n${args}`
      return [{ type: 'text', text: prompt }]
    },
  })
}
