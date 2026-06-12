# Sync Protocol

This is the standing protocol for keeping Codex and Claude correlated across PACO work.

## Single Source Per Domain

- Strategy, specs, and lessons live in the PACO Build Playbook in Linear. Claude owns that domain.
- Technical and code truth lives in repo `docs/`. Codex owns that domain.
- Neither Claude nor Codex edits the other's domain silently.

## Sync Is Automatic, Not Requested

- At the end of every Codex work session, Codex appends any new technical lesson learned to `docs/CODEX_LOG.md`, one line each: what broke, what fixed it, and the rule going forward.
- At the start of every Codex session, Codex reads `docs/MOBILE_CHECKLIST.md`, `docs/DEBUGGING_LOOP.md`, and `docs/SYNC_PROTOCOL.md`, then applies them.
- When Sam says "sync playbook," Codex pulls the latest lessons Claude has flagged and mirrors them into repo `docs/`.

## Milestone Rule

- Every milestone writes to both memory layers: Claude updates the Linear playbook, and Codex mirrors the technical half into repo `docs/` in the same session.
- A lesson that lives in only one place is considered not captured.
