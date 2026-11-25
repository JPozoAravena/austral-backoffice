# CLAUDE.md

Project context, layout, architecture, commands, conventions, security rules and phases are in [AGENTS.md](AGENTS.md). Read it first.

Claude Code specifics:

- Do only what the current phase issue asks; do not touch files outside its scope without saying so.
- Use `graphify query` before reading files if `graphify-out/` exists.
- Before finishing, run `npm run typecheck` and `npm run lint` and fix what they report. Write tests only when asked.
- Work on a branch per phase and never commit `.env`.
