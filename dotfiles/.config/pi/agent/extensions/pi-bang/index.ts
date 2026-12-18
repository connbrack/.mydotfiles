/**
 * pi-bang: bang shortcuts for prompts.
 *
 * Type `!s rust async runtimes` and the prompt sent to the agent becomes
 * `search the web rust async runtimes`. Bangs work anywhere in the prompt,
 * any number of times. A bang must be followed by whitespace or end of input,
 * so `!s` expands but `!sudo` does not.
 *
 * Bash interplay: pi runs prompts starting with `!` as shell commands. If the
 * first token is a configured bang, pi-bang expands it before pi sees it, so no
 * shell command runs. Any other leading `!cmd` still goes to bash as usual.
 *
 * Config: <agent dir>/pi-bang.json, created from config/default.json on first run.
 * Shape: flat map of bang key to prompt text, e.g. { "s": "search the web" }.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { getAgentDir, type ExtensionAPI, type ExtensionContext } from "@earendil-works/pi-coding-agent";
import { matchesKey } from "@earendil-works/pi-tui";

type BangMap = Record<string, string>;

const CONFIG_NAME = "pi-bang.json";
const DEFAULT_CONFIG = join(dirname(fileURLToPath(import.meta.url)), "config", "default.json");

function configPath(): string {
	return join(getAgentDir(), CONFIG_NAME);
}

/** Load the user config, seeding it from the bundled default on first run. */
function loadBangs(): { bangs: BangMap; error?: string } {
	const path = configPath();
	try {
		if (!existsSync(path)) {
			mkdirSync(dirname(path), { recursive: true });
			writeFileSync(path, readFileSync(DEFAULT_CONFIG, "utf8"));
		}
		const raw: unknown = JSON.parse(readFileSync(path, "utf8"));
		if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
			return { bangs: {}, error: `${path}: expected a JSON object of "key": "prompt"` };
		}
		const bangs: BangMap = {};
		for (const [key, value] of Object.entries(raw)) {
			if (typeof value === "string" && key.length > 0 && !/\s/.test(key)) bangs[key] = value;
		}
		return { bangs };
	} catch (err) {
		return { bangs: {}, error: `${path}: ${(err as Error).message}` };
	}
}

function escapeRegex(s: string): string {
	return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Build a matcher for `!key` preceded by start/whitespace and followed by whitespace/end. */
function buildMatcher(bangs: BangMap): RegExp | undefined {
	const keys = Object.keys(bangs).sort((a, b) => b.length - a.length).map(escapeRegex);
	if (keys.length === 0) return undefined;
	return new RegExp(`(^|\\s)!(${keys.join("|")})(?=\\s|$)`, "g");
}

export function expand(
	text: string,
	bangs: BangMap,
	matcher = buildMatcher(bangs),
	used?: Set<string>,
): string {
	if (!matcher) return text;
	return text.replace(matcher, (_m, lead: string, key: string) => {
		used?.add(bangs[key]!);
		return lead + bangs[key];
	});
}

/** Wrap each inserted prompt in backticks for display. Skips prompts containing backticks. */
function highlight(markdown: string, prompts: Set<string>): string {
	let out = markdown;
	for (const p of [...prompts].sort((a, b) => b.length - a.length)) {
		if (p.includes("`")) continue;
		out = out.split(p).join("`" + p + "`");
	}
	return out;
}

export default function piBang(pi: ExtensionAPI) {
	let bangs: BangMap = {};
	let matcher: RegExp | undefined;
	// Expanded prompt text -> prompts inserted into it. Display-only, in-memory:
	// restored sessions render without highlight.
	const expanded = new Map<string, Set<string>>();

	const expandAndRecord = (text: string): string => {
		const used = new Set<string>();
		const out = expand(text, bangs, matcher, used);
		if (used.size > 0) {
			const key = out.trim();
			const prev = expanded.get(key);
			expanded.set(key, prev ? new Set([...prev, ...used]) : used);
		}
		return out;
	};

	const reload = (ctx?: ExtensionContext) => {
		const result = loadBangs();
		bangs = result.bangs;
		matcher = buildMatcher(bangs);
		if (result.error) ctx?.ui.notify(`pi-bang: ${result.error}`, "error");
	};

	/** True if the text's first token is a configured bang (would otherwise hit bash). */
	const startsWithBang = (text: string): boolean => {
		const m = text.match(/^!(\S+)(?=\s|$)/);
		return !!m && Object.hasOwn(bangs, m[1]!);
	};

	pi.on("session_start", (_event, ctx) => {
		reload(ctx);
		if (!ctx.hasUI) return;
		// Leading `!` is routed to bash before the `input` event fires, so expand a
		// leading bang in the editor right before Enter submits it.
		ctx.ui.onTerminalInput((data) => {
			if (!matchesKey(data, "enter")) return undefined;
			const text = ctx.ui.getEditorText();
			if (!startsWithBang(text.trimStart())) return undefined;
			ctx.ui.setEditorText(expandAndRecord(text.trimStart()));
			return undefined; // let Enter through so pi submits the expanded text
		});
	});

	// Expand bangs anywhere else in the prompt (also covers RPC input).
	pi.on("input", (event) => {
		// A leading bang was already expanded by the Enter hook; merge its record.
		const prior = expanded.get(event.text.trim());
		const text = expandAndRecord(event.text);
		if (prior && text !== event.text) {
			const key = text.trim();
			expanded.set(key, new Set([...prior, ...(expanded.get(key) ?? [])]));
		}
		return text === event.text ? { action: "continue" } : { action: "transform", text };
	});

	// Display-only: highlight expansions in the transcript. Model sees plain text.
	pi.registerMarkdownTransformer(
		(markdown) => {
			const prompts = expanded.get(markdown.trim());
			return prompts ? highlight(markdown, prompts) : markdown;
		},
		{ messageTypes: ["user"] },
	);

	pi.registerCommand("bang", {
		description: "List pi-bang shortcuts (`/bang reload` re-reads the config)",
		handler: async (args, ctx) => {
			if (args.trim() === "reload") {
				reload(ctx);
				ctx.ui.notify(`pi-bang: loaded ${Object.keys(bangs).length} bangs`, "info");
				return;
			}
			const keys = Object.keys(bangs).sort();
			if (keys.length === 0) {
				ctx.ui.notify(`pi-bang: no bangs configured. Edit ${configPath()}`, "warning");
				return;
			}
			const width = Math.max(...keys.map((k) => k.length)) + 1;
			const lines = keys.map((k) => `!${k.padEnd(width)} ${bangs[k]}`);
			ctx.ui.notify(`pi-bang (${configPath()})\n${lines.join("\n")}`, "info");
		},
	});
}
