import assert from "node:assert/strict";
import { createServer, type Socket } from "node:net";
import test from "node:test";
import { createEmailProvider } from "../src/features/email/provider";

test("development SMTP adapter sends to a disposable loopback server", async () => {
  let message = "";
  const sockets = new Set<Socket>();
  const server = createServer((socket) => {
    sockets.add(socket); socket.on("close", () => sockets.delete(socket)); socket.write("220 localhost test SMTP\r\n");
    let buffer = "", readingMessage = false;
    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      for (;;) {
        const end = buffer.indexOf("\r\n"); if (end < 0) break;
        const line = buffer.slice(0, end); buffer = buffer.slice(end + 2);
        if (readingMessage) {
          if (line === ".") { readingMessage = false; socket.write("250 accepted\r\n"); }
          else message += `${line}\n`;
        } else if (/^EHLO /i.test(line)) socket.write("250-localhost\r\n250 8BITMIME\r\n");
        else if (/^(MAIL FROM|RCPT TO):/i.test(line)) socket.write("250 accepted\r\n");
        else if (line.toUpperCase() === "DATA") { readingMessage = true; socket.write("354 continue\r\n"); }
        else if (line.toUpperCase() === "QUIT") { socket.end("221 bye\r\n"); }
        else socket.write("250 ok\r\n");
      }
    });
  });
  await new Promise<void>((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); });
  const before = { ...process.env };
  try {
    const address = server.address(); assert.ok(address && typeof address !== "string");
    process.env.EMAIL_PROVIDER = "mailpit"; process.env.SMTP_HOST = "127.0.0.1"; process.env.SMTP_PORT = String(address.port); process.env.EMAIL_FROM = "school@example.com";
    Reflect.set(process.env, "NODE_ENV", "test");
    await createEmailProvider().send({ to: "recipient@example.com", subject: "Synthetic message", text: "Local test only", html: "<p>Local test only</p>" });
    assert.match(message, /Subject: Synthetic message/);
  } finally {
    for (const key of ["EMAIL_PROVIDER", "SMTP_HOST", "SMTP_PORT", "EMAIL_FROM", "NODE_ENV"]) {
      if (before[key] === undefined) delete process.env[key]; else process.env[key] = before[key];
    }
    for (const socket of sockets) socket.destroy();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
