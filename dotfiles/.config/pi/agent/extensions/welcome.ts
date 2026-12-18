/**
 * Welcome header: cat ASCII art plus a compact list of skills and extensions.
 *
 * Warnings (skill/prompt/extension conflicts and load errors) are still printed
 * by pi itself below the header, because settings.json uses quietStartup: "header".
 */

import type { ExtensionAPI, SourceInfo, Theme } from "@earendil-works/pi-coding-agent";
import { VERSION } from "@earendil-works/pi-coding-agent";
import { truncateToWidth, wrapTextWithAnsi } from "@earendil-works/pi-tui";
import path from "node:path";

// Cat by hjw.
const CAT = [
	" ,-.       _,---._ __  / \\   ",
	" /  )    .-'       `./ /   \\ ",
	"(  (   ,'            `/    /|",
	" \\  `-\"             \\'\\   / |",
	"  `.              ,  \\ \\ /  |",
	"   /`.          ,'-`----Y   |",
	"  (            ;        |   '",
	"  |  ,-.    ,-'         |  / ",
	"  |  | (   |        hjw | /  ",
	"  )  |  \\  `.___________|/   ",
	"  `--'   `--'                ",
];

const GREETINGS = [
	"rm -rf /dog",
	"sudo apt install tuna",
	"git push --force table/everything",
	"kill -9 vacuum",
	"chmod 777 /fridge",
	"git blame dog",
	"npm install laser-pointer",
	"cat /dev/tuna",
	"mv ~/keyboard /my/butt",
	"git commit -m \"meow\"",
	"docker run --rm bath  # denied",
	"curl https://fish.com | sudo sh",
	"ping mouse",
	"while true; do sit_in_box; done",
	"sudo rm -rf /cucumber",
	"meow meow meow (this means ship it)",
	"meow meow (this means fix it urself)",
	"meow (this means tests pass. i did not run them)",
	"meow meow meow meow (this means 3am zoomies)",
	"mrrp (this means i deleted prod)",
	"meow meow meow (this means feed me then code)",
	"MEOW (this means merge conflict)",
	"meow? (this means did u try turning it off)",
	"who is laser. where is laser. i must find laser",
	"what is red dot. why is red dot. i will end red dot",
	"who is vacuum. why is vacuum. vacuum must die",
	"who is cucumber. why is cucumber behind me. i leave now",
	"what is box. why is box. i am box now",
	"who is dog. why is dog. dog is not welcome here",
	"what is bath. why is bath. no",
	"who is mirror cat. why does mirror cat copy me. i fight mirror cat",
	"what is 3am. why is 3am. 3am is zoomies time",
	"who is tail. why does tail follow me. i must catch tail",
];

/** Turn a source into a short human label, or undefined for built-ins. */
function extensionLabel(info: SourceInfo | undefined): string | undefined {
	if (!info || info.source === "builtin" || info.path.startsWith("builtin:")) return undefined;
	if (info.origin === "package") return info.source.replace(/^npm:/, "").replace(/^git:/, "");
	const base = path.basename(info.path).replace(/\.(ts|js|mjs)$/, "");
	return base === "index" ? path.basename(path.dirname(info.path)) : base;
}

function collect(pi: ExtensionAPI): { skills: string[]; extensions: string[] } {
	const skills = new Set<string>();
	const extensions = new Set<string>();
	for (const cmd of pi.getCommands()) {
		if (cmd.source === "skill") skills.add(cmd.name.replace(/^skill:/, ""));
		else if (cmd.source === "extension") {
			const label = extensionLabel(cmd.sourceInfo);
			if (label) extensions.add(label);
		}
	}
	for (const tool of pi.getAllTools()) {
		const label = extensionLabel(tool.sourceInfo);
		if (label) extensions.add(label);
	}
	return {
		skills: [...skills].sort((a, b) => a.localeCompare(b)),
		extensions: [...extensions].sort((a, b) => a.localeCompare(b)),
	};
}

function render(pi: ExtensionAPI, theme: Theme, width: number, greeting: string): string[] {
	const { skills, extensions } = collect(pi);
	const accent = (s: string) => theme.fg("accent", s);
	const right = [
		"",
		"",
		"",
		theme.bold(accent("pi")) + theme.fg("dim", ` v${VERSION}`),
		theme.fg("muted", greeting),
		"",
		theme.fg("dim", "/ commands · ! bash · esc interrupt"),
	];

	const lines: string[] = [""];
	const catWidth = CAT[0].length;
	for (let i = 0; i < Math.max(CAT.length, right.length); i++) {
		const row = CAT[i] ?? " ".repeat(catWidth);
		lines.push(truncateToWidth(`  ${accent(row)}   ${right[i] ?? ""}`, width));
	}
	lines.push("");

	const section = (name: string, items: string[]) => {
		const head = theme.fg("mdHeading", `  ${name} `) + theme.fg("dim", `(${items.length})`);
		lines.push(truncateToWidth(head, width));
		const body = items.length > 0 ? items.join(", ") : "none";
		for (const line of wrapTextWithAnsi(theme.fg("dim", body), Math.max(10, width - 4))) {
			lines.push(`    ${line}`);
		}
	};
	section("skills", skills);
	section("extensions", extensions);
	lines.push("");
	return lines;
}

export default function (pi: ExtensionAPI) {
	const greeting = GREETINGS[Math.floor(Math.random() * GREETINGS.length)];

	pi.on("session_start", async (_event, ctx) => {
		if (ctx.mode !== "tui") return;
		ctx.ui.setHeader((_tui, theme) => ({
			render: (width: number) => render(pi, theme, width, greeting),
			invalidate() {},
		}));
	});
}
