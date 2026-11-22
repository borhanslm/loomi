# model-router

A Claude Code mod that picks the model for each **subagent** based on the task:

| Tier | Model | Typical tasks |
| --- | --- | --- |
| simple | `haiku` | find, list, read, summarize, rename |
| medium | `sonnet` | implement a function, write tests, a focused fix |
| complex | `opus` | refactors, architecture, migrations, repo-wide or risky work |

## How it works
It uses the documented `agent.spawn` hook and sets `model` on the spawn input before the engine picks the model.
`hooks/classify.ts` gives each task (prompt + description) a score on three axes:
- **complexity**: keywords for design, refactor or debug work count up, lookup words count down, and long prompts score higher;
- **risk**: destructive or production words (delete, deploy, schema, terraform…) and security-sensitive words;
- **repository scope**: words like "entire codebase" or "across services", plus how many file paths the prompt names.

A total score of 0–1 picks haiku, 2–5 sonnet, and 6 or more opus.

**Sensitive change review** (default on): if the task touches auth, secrets, crypto, payments or PII, it goes to opus and a review checklist is added to the subagent's prompt.
**Escalation** (default on): a prompt that says it's a retry ("try again", "previous attempt failed"), or a task whose last subagent with the same description ended in an error or refusal, moves up one tier.

## Scope and limits
- This changes **subagent models only**. The Mods API has no supported way to change the main session's model, and this mod doesn't try. Use `/model` for that.
- Forks always use the parent's model, so they're skipped.
- If the caller already named a model, that choice is kept (option `respectExplicitModel`).
- If the session forces one model on every subagent, that setting wins over this mod.
- **Billing:** a cheaper model doesn't mean a lower bill or a slower drain on your limits in every case. On a Claude subscription (Pro/Max/Team), usage counts against your plan's limits, not per-token API prices. With an API key, Bedrock or Vertex you pay per-token rates. Check your own plan.

## Safe fallback
- The hook has a `.catch` handler: if classification or the override throws, the subagent is spawned exactly as the caller asked, and a debug line records it.
- The classifier is a pure function: it makes no network or model calls and adds no delay worth noticing.
- To turn the mod off, disable the plugin or uninstall it.

## Install
```sh
# try it for one session
claude --plugin-dir /path/to/model-router
# or install from this repo as a marketplace
claude plugin marketplace add /path/to/loomi
claude plugin install model-router
```
Options are set in the `/config` menu or in `settings.json`:
```json
{ "pluginConfigs": { "model-router": { "escalation": true, "sensitiveReview": true, "respectExplicitModel": true } } }
```

## Logs
Every routing decision goes to the debug log (`claude --debug`), for example:
`model-router: "fix reset" → opus (c=1 r=2 s=0; sensitive: password; sensitive → opus)`.
The status line shows the last route, such as `subagent → sonnet`.

## Tests
```sh
claude plugin validate .
claude plugin test .
```
