# AGENTS.md

## Agent skills

### Issue tracker

Issues and specs are tracked as committed local markdown files under `docs/issues/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-label triage vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout (`GLOSSARY.md` and `docs/adr/` at the repo root). See `docs/agents/domain.md`.

## Workflow

- **Pre-review staging**: Before running `/code-review` on uncommitted work, stage untracked files with `git add -N` so `git diff` includes new files.
- **Search**: Prefer `git grep` over recursive `grep` so ignored build artifacts (such as `.next/`) are skipped.
- **Smoke testing**: When asked for a smoke test, provide a manual step-by-step checklist for the user to run unless they ask you to execute it.
- **Modern Web Guidance**: Retrieve only targeted single guides needed for the task rather than broad multi-guide bundles.

## Ticket completion

When you finish implementing and verifying a ticket, play an audible ding by running:

```sh
afplay docs/agents/linhmitto-bellding-254774.mp3
```

