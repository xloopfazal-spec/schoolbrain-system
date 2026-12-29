import { emitKeypressEvents, type Key } from "node:readline";
import { stdin, stdout } from "node:process";

export function editHiddenInput(value: string, text: string | undefined, key: Pick<Key, "name" | "ctrl" | "meta">): string {
  if (key.name === "backspace") return Array.from(value).slice(0, -1).join("");
  if (key.ctrl || key.meta || key.name === "escape" || !text || text.includes("\u001b")) return value;
  if (["up", "down", "left", "right", "home", "end", "delete", "tab"].includes(key.name ?? "")) return value;
  return value + text;
}

/** Read a secret from an interactive terminal without echoing it. */
export async function readHidden(prompt: string): Promise<string> {
  if (!stdin.isTTY || !stdout.isTTY) throw new Error("An interactive terminal is required.");
  stdout.write(prompt);
  emitKeypressEvents(stdin);
  stdin.setRawMode(true);
  stdin.resume();
  return new Promise((resolve, reject) => {
    let value = "";
    function finish() { stdin.off("keypress", onKey); stdin.setRawMode(false); stdin.pause(); stdout.write("\n"); }
    function onKey(text: string | undefined, key: Key) {
      if (key.ctrl && key.name === "c") { finish(); reject(new Error("Cancelled.")); return; }
      if (key.name === "return" || key.name === "enter") { finish(); resolve(value); return; }
      value = editHiddenInput(value, text, key);
    }
    stdin.on("keypress", onKey);
  });
}
