import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

// Notify tmux when pi is idle and waiting for input. On by default; toggle with /notify.
export default function (pi: ExtensionAPI) {
  let enabled = true;

  pi.registerCommand("notify", {
    description: "Toggle tmux notify (on|off, no arg = toggle)",
    handler: async (args, ctx) => {
      const a = args?.trim();
      enabled = a === "on" ? true : a === "off" ? false : !enabled;
      ctx.ui.notify(`tmux notify ${enabled ? "on" : "off"}`, "info");
    },
  });

  pi.on("agent_settled", async () => {
    if (!enabled || !process.env.TMUX) return;
    // Bell: tmux flags window/session (monitor-bell, session_alerts).
    process.stdout.write("\x07");
  });
}
