# What reaches the desktop shell

A fixed set of runs (`runs.tsx`) - Meno starting and its settings changed, a
first start, typefaces, the clipboard, Office, PDFs, the window, a workspace
saved and exported - each done through the functions the interface calls,
against a stand-in for the desktop shell (`shell.ts`). The stand-in writes down
each command that reaches it, with its arguments and headers, in order. It
stands at the one door the shell's packages share
(`window.__TAURI_INTERNALS__`), so a call moved from one file to another, as
calls move behind the platform (docs/ARCHITECTURE.md, *Meno in a browser
page*), leaves the trace as it was, to the byte.

What goes through the platform's own way to the shell
(`lib/platform/app/transport.ts`) is written down there as well, into
`traces/platform/`, and is the same commands with the same arguments, none sent
past it: moved calls are added there, and nowhere else. What a package of the
shell's asks for itself, a command whose name begins `plugin:`, is not in it:
that is the package's business, and only the files that may import such a
package can ask for it (`lib/platform/shellTies.test.ts`). It is in `traces/`
as everything is.

```
npx vitest run src/test/shellTrace      # compared with traces/
npx vitest run src/test/shellTrace -u   # recorded anew
```

- `traces/` holds one file a run. A pull request that moves calls changes none
  of them, nor the runs; what it adds is in `traces/platform/`.
- A run for calls that have none yet is added, and its trace recorded, in a
  commit before the one that moves them.
- A trace is recorded anew only by a change that means to send something else:
  what the settings file or a workspace's file holds, or how ethane is drawn.
- Bytes that are a short text are written out; others by their length and
  SHA-256. The machine, the time and the chance numbers are the same each run,
  whatever order the modules load in. The time is also read the same in every
  time zone (a workspace's file holds the hour each of its entries was written,
  in the machine's own zone), so a trace recorded on one machine holds on any.

Not in it: what the app's window itself does at the start (`src/App.tsx`: files
opened with Meno, updates, the menus), a file opened from a dialog, and drags
that come through the shell.
