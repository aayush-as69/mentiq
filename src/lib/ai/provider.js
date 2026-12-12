import { getCloudApiKey, isOfflineMode, readSettings } from "@/lib/settings";

const CLOUD_PROVIDERS = new Set(["gemini", "openai", "anthropic", "compatible"]);

function resolveConfig() {
  const settings = readSettings();
  const offline = isOfflineMode();
  const cfg = settings.ai ?? {};
  const mode = (cfg.mode || (process.env.AI_PROVIDER ? "cloud" : "offline")).toLowerCase();

  // Level 1: Strictly offline deterministic engine
  if (mode === "offline") {
    return { level: "offline", provider: "none", offlineBlocked: false, available: false, reason: "Offline core active" };
  }

  // Level 2: Local AI (Ollama / llama.cpp-compatible endpoint)
  if (mode === "local") {
    const endpoint = (cfg.localEndpoint || process.env.AI_BASE_URL || "http://127.0.0.1:11434").replace(/\/+$/, "");
    const provider = endpoint.includes(":8080") || endpoint.includes("/v1") ? "llamacpp" : "ollama";
    const model = cfg.localModel || process.env.AI_MODEL || (provider === "ollama" ? "llama3.2" : "local-model");
    const isLoopback = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:\/.*)?$/i.test(endpoint);
    if (offline && !isLoopback) {
      return {
        level: "offline",
        provider: "none",
        offlineBlocked: true,
        available: false,
        reason: "Non-loopback local AI blocked while Offline Mode is enabled",
      };
    }
    return { level: "local", provider, baseUrl: endpoint, model, offlineBlocked: false, available: true };
  }

  // Level 3: Cloud AI (disabled in Offline Mode and disabled unless API key present)
  if (offline) {
    return {
      level: "offline",
      provider: "none",
      offlineBlocked: true,
      available: false,
      reason: "Cloud AI disabled automatically while Offline Mode is enabled",
    };
  }

  const configuredCloud = (cfg.cloudProvider || process.env.AI_PROVIDER || "none").toLowerCase();
  const provider = CLOUD_PROVIDERS.has(configuredCloud) ? configuredCloud : "none";
  const apiKey = getCloudApiKey();
  if (provider === "none" || !apiKey) {
    return { level: "offline", provider: "none", offlineBlocked: false, available: false, reason: "No cloud API key configured" };
  }

  const defaultModels = {
    gemini: "gemini-2.0-flash",
    openai: "gpt-4o-mini",
    anthropic: "claude-3-5-haiku-latest",
    compatible: "gpt-4o-mini",
  };
  const model = cfg.cloudModel || process.env.AI_MODEL || defaultModels[provider];
  const baseUrl = (cfg.cloudBaseUrl || process.env.AI_BASE_URL || "").replace(/\/+$/, "");
  return { level: "cloud", provider, apiKey, model, baseUrl, offlineBlocked: false, available: true };
}

export function activeAiStatus() {
  const c = resolveConfig();
  return {
    level: c.level,
    provider: c.provider,
    model: c.model ?? null,
    available: c.available,
    offlineBlocked: Boolean(c.offlineBlocked),
    reason: c.reason ?? null,
  };
}

export function aiProviderName() {
  return resolveConfig().provider;
}

export const aiEnabled = () => resolveConfig().available;

async function callProvider(cfg, { system, prompt, maxTokens, signal }) {
  if (cfg.provider === "ollama") {
    const res = await fetch(`${cfg.baseUrl}/api/chat`, {
      method: "POST",
      signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: cfg.model,
        stream: false,
        messages: [
          { role: "system", content: system },
          { role: "user", content: prompt },
        ],
        options: { temperature: 0.2, num_predict: maxTokens },
      }),
    });
    if (!res.ok) throw new Error(`Ollama returned HTTP ${res.status}`);
    const json = await res.json();
    return json.message?.content ?? null;
  }

  if (cfg.provider === "llamacpp" || cfg.provider === "openai" || cfg.provider === "compatible") {
    const base =
      cfg.baseUrl ||
      (cfg.provider === "llamacpp" ? "http://127.0.0.1:8080/v1" : "https://api.openai.com/v1");
    const endpoint = base.endsWith("/v1") ? `${base}/chat/completions` : `${base}/v1/chat/completions`;
    const headers = { "Content-Type": "application/json" };
    if (cfg.apiKey) headers.Authorization = `Bearer ${cfg.apiKey}`;
    const res = await fetch(endpoint, {
      method: "POST",
      signal,
      headers,
      body: JSON.stringify({
        model: cfg.model,
        max_tokens: maxTokens,
        temperature: 0.25,
        messages: [
          { role: "system", content: system },
          { role: "user", content: prompt },
        ],
      }),
    });
    if (!res.ok) throw new Error(`${cfg.provider} returned HTTP ${res.status}`);
    const json = await res.json();
    return json.choices?.[0]?.message?.content ?? null;
  }

  if (cfg.provider === "gemini") {
    const base = cfg.baseUrl || "https://generativelanguage.googleapis.com/v1beta";
    const url = `${base}/models/${encodeURIComponent(cfg.model)}:generateContent`;
    const res = await fetch(url, {
      method: "POST",
      signal,
      headers: { "Content-Type": "application/json", "x-goog-api-key": cfg.apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.25, maxOutputTokens: maxTokens },
      }),
    });
    if (!res.ok) throw new Error(`Gemini returned HTTP ${res.status}`);
    const json = await res.json();
    return json.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || null;
  }

  if (cfg.provider === "anthropic") {
    const base = cfg.baseUrl || "https://api.anthropic.com/v1";
    const res = await fetch(`${base}/messages`, {
      method: "POST",
      signal,
      headers: {
        "Content-Type": "application/json",
        "x-api-key": cfg.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: cfg.model,
        max_tokens: maxTokens,
        system,
        messages: [{ role: "user", content: prompt }],
      }),
    });
    if (!res.ok) throw new Error(`Anthropic returned HTTP ${res.status}`);
    const json = await res.json();
    return json.content?.[0]?.text ?? null;
  }

  return null;
}

/** Returns generated text or null cleanly; respects timeouts, offline mode, and cancellation. */
export async function generateText({ system, prompt, maxTokens = 500, timeoutMs = 12000, signal: externalSignal } = {}) {
  const cfg = resolveConfig();
  if (!cfg.available) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener("abort", () => controller.abort(), { once: true });
  }

  try {
    const text = await callProvider(cfg, { system, prompt, maxTokens, signal: controller.signal });
    return typeof text === "string" && text.trim() ? text.trim() : null;
  } catch (error) {
    if (error?.name !== "AbortError") {
      console.warn(`[ai:${cfg.provider}] generation error:`, error.message);
    }
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Explicit provider connectivity check from Settings or Tutor (never logs secret keys). */
export async function testAiConnection() {
  const cfg = resolveConfig();
  if (!cfg.available) {
    return { ok: false, ...activeAiStatus(), message: cfg.reason || "No AI provider active." };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const reply = await callProvider(cfg, {
      system: "Respond concisely.",
      prompt: "Reply with OK.",
      maxTokens: 16,
      signal: controller.signal,
    });
    return {
      ok: Boolean(reply),
      level: cfg.level,
      provider: cfg.provider,
      model: cfg.model,
      message: reply ? `Connected to ${cfg.provider} (${cfg.model}).` : "Provider returned an empty reply.",
    };
  } catch (err) {
    return {
      ok: false,
      level: cfg.level,
      provider: cfg.provider,
      model: cfg.model,
      message: err?.name === "AbortError" ? "Connection timed out after 8s." : String(err?.message || "Connection failed."),
    };
  } finally {
    clearTimeout(timer);
  }
}
