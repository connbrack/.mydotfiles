# pi-bang

Bang shortcuts for [pi](https://github.com/earendil-works/pi) prompts.

```
!s rust async runtimes      ->  search the web rust async runtimes
look into this bug !r !s    ->  look into this bug review this code for bugs and edge cases search the web
```

## Rules

- A bang is `!` plus a configured key.
- It must sit at the start of the prompt or after whitespace.
- It must be followed by whitespace or the end of the prompt. `!s` expands. `!sudo` and `foo!s` do not.
- Bangs work anywhere in the prompt, any number of times.
- Expansion happens on submit. The editor text is not changed while you type.
- In the transcript, expanded text is shown as inline code (`search the web`). This is display-only: the model receives plain text. Messages from restored sessions are shown without highlight.

## Bash commands

pi runs prompts that start with `!` as shell commands. pi-bang checks the first token:

- If it is a configured bang (for example `!s ...`), pi-bang expands it and no shell command runs.
- Otherwise (for example `!ls`, `!sudo ...`, `!!git status`), pi runs the shell command as usual.

Do not use a key that matches a shell command you run with `!`. That command would be shadowed.

## Config

The config is at `~/.pi/agent/pi-bang.json` (pi's agent directory). On first run it is created from `config/default.json`. It is a flat map of key to prompt text:

```json
{
	"s": "search the web",
	"r": "review this code for bugs and edge cases"
}
```

Keys must not contain whitespace.

## Commands

- `/bang`: list configured bangs.
- `/bang reload`: re-read the config without restarting pi.

## Install

```bash
pi install git:github.com/<you>/pi-bang
```

Or place the folder in `~/.pi/agent/extensions/`.

## License

GPL-3.0
