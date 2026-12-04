# Code lab (`/?flow`)

A page with the JavaScript sandbox alone, outside the editor: code with Vue's reactivity, results beside each
line, temporary values, the history of watchers and of changes, TypeScript completion.

The page only shows the `script-playground` widget. What it is built from:

- `src/shared/lib/js-sandbox/` — runs code in a sandboxed frame and worker and reports what every line produced
  (`acorn` rewrites the code for that).
- `src/shared/lib/js-language/` — highlighting, editing keys, TypeScript's completion, hover and type errors
  (`typescript` runs in a worker of its own).
- `src/modules/ui-builder/widgets/script-playground/` — the editor with its panels.

The formula board that used to live here was removed; it is in the git history.

To remove the page: delete this folder and its line in `src/main.ts`.
