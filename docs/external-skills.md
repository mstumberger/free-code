# External Skills

The free-code-edit CLI supports installing external skill repositories from the community. These skills extend the built-in capabilities with additional prompts and workflows.

## Default External Skill Repositories

The following repositories are included by default:

### [Andrej Karpathy Skills](https://github.com/forrestchang/andrej-karpathy-skills)
LLM and neural network skills inspired by Andrej Karpathy's teachings.

### [Claude Meta Skills](https://github.com/paoloanzn/Claude-meta-skill)
Meta-level skills for improving AI interactions and prompt engineering.

### [Mempalace](https://github.com/paoloanzn/mempalace)
Memory palace and knowledge management skills for AI assistants.

## Usage

### List External Skills

```bash
free-code /external-skills list
```

### Install a Specific Repository

```bash
free-code /external-skills install andrej-karpathy-skills
```

### Install All Default Repositories

```bash
free-code /external-skills install-default
```

### Update Installed Repositories

```bash
# Update all installed repositories
free-code /external-skills update

# Update a specific repository
free-code /external-skills update andrej-karpathy-skills
```

### Uninstall a Repository

```bash
free-code /external-skills uninstall andrej-karpathy-skills
```

## Installation Directory

External skills are cloned to:
```
~/.claude/external-skills/repos/
```

Each repository has its own subdirectory. Skills from these repositories are automatically loaded when the CLI starts.

## Adding Custom Repositories

To add your own skill repository, edit `src/skills/externalSkills.ts` and add an entry to the `DEFAULT_EXTERNAL_REPOS` array:

```typescript
{
  id: 'my-custom-skills',
  url: 'https://github.com/username/repo.git',
  name: 'My Custom Skills',
  description: 'Description of what skills this provides',
  default: false,  // Set to true to install by default
}
```

## Skill Repository Format

A skill repository should contain markdown files following the standard skill format. Each skill should be in its own directory with a `SKILL.md` file:

```
my-skills/
  my-skill/
    SKILL.md
  another-skill/
    SKILL.md
```

Or use a subdirectory if your repository contains other files:

```
my-repo/
  skills/
    my-skill/
      SKILL.md
  README.md
  package.json
```

## Disabling External Skills

To skip external skills installation during initialization:

```bash
export SKIP_EXTERNAL_SKILLS=1
```

Or skip during install script:

```bash
SKIP_EXTERNAL_SKILLS=1 bash install.sh
```
