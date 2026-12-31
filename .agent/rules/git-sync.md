# Git Sync Rule
- Never stage or commit `.env`, `.gev-cache/`, `node_modules/`, or secret tokens.
- Run typecheck/tests before committing when available.
- After completing a task, stage changes, commit with a clear conventional message, run `git pull --rebase origin main`, and push to `origin main`.
