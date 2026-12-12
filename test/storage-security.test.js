import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { scrubSecrets } from "../src/lib/logger.js";
import { getCloudApiKey, hasCloudApiKey, readSettings, writeSecrets, writeSettings } from "../src/lib/settings.js";
import { ensureDataStructure, safeJoin } from "../src/lib/storage.js";

test("safeJoin rejects path traversal and escaping paths", () => {
  const base = path.resolve("C:/tmp/mentiq-test");
  assert.ok(safeJoin(base, "docs", "note.pdf").startsWith(base));
  assert.throws(() => safeJoin(base, "../outside.txt"), /escapes/);
  assert.throws(() => safeJoin(base, "bad\0name"), /Invalid path/);
});

test("scrubSecrets redacts API keys and tokens in nested log objects", () => {
  const cleaned = scrubSecrets({
    apiKey: "sk-supersecret1234567890",
    msg: "Failed calling AIzaSyDummySecretToken1234567890123",
    nested: { authorization: "Bearer secret-token" },
  });
  assert.equal(cleaned.apiKey, "[REDACTED]");
  assert.ok(!cleaned.msg.includes("AIzaSy"));
  assert.equal(cleaned.nested.authorization, "[REDACTED]");
});

test("settings and secrets remain separate inside local workspace", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "mentiq-settings-"));
  try {
    ensureDataStructure(dir);
    const updated = writeSettings({ offlineMode: true, theme: "dark" }, dir);
    assert.equal(updated.offlineMode, true);
    assert.equal(updated.theme, "dark");

    writeSecrets({ cloudApiKey: "test-secret-123" }, dir);
    assert.equal(hasCloudApiKey(dir), true);
    assert.equal(getCloudApiKey(dir), "test-secret-123");

    const settingsOnly = readSettings(dir);
    assert.equal(JSON.stringify(settingsOnly).includes("test-secret-123"), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
