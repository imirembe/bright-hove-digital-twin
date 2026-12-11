import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sites } from "../scripts/vite/sites-vite-plugin.ts";

async function buildWithIdentity(root) {
  const plugin = sites({ portable: true });
  plugin.configResolved({ root, command: "build" });
  await plugin.closeBundle();
}

test("a public clone builds without a private Sites hosting identity and removes stale hosting output", async () => {
  const root = await mkdtemp(join(tmpdir(), "digital-twin-portable-"));
  try {
    await mkdir(join(root, "dist/.openai"), { recursive: true });
    await writeFile(join(root, "dist/.openai/hosting.json"), "stale");
    await buildWithIdentity(root);
    await assert.rejects(readFile(join(root, "dist/.openai/hosting.json")), { code: "ENOENT" });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("an explicitly configured Sites build still packages its identity and migrations", async () => {
  const root = await mkdtemp(join(tmpdir(), "digital-twin-hosted-"));
  try {
    await mkdir(join(root, ".openai"));
    await mkdir(join(root, "drizzle"));
    await writeFile(join(root, ".openai/hosting.json"), "{\"example\":true}\n");
    await writeFile(join(root, "drizzle/example.sql"), "SELECT 1;\n");
    await buildWithIdentity(root);
    assert.equal(await readFile(join(root, "dist/.openai/hosting.json"), "utf8"), "{\"example\":true}\n");
    assert.equal(await readFile(join(root, "dist/.openai/drizzle/example.sql"), "utf8"), "SELECT 1;\n");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
