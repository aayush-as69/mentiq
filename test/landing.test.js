import assert from "node:assert/strict";
import test from "node:test";
import { LANDING_CSP, LANDING_HTML } from "../src/lib/landing.js";
import { isAllowedHost, isTrustedRequest } from "../src/lib/origin.js";

const headers = (h) => new Headers(h);

test("only this computer's host names are allowed", () => {
  for (const host of ["localhost:3000", "127.0.0.1:3000", "[::1]:3000"]) assert.equal(isAllowedHost(headers({ host })), true, host);
  for (const host of ["mentiq.vercel.app", "127.0.0.1.evil.example", ""]) assert.equal(isAllowedHost(headers({ host })), false, host);
});

test("other hosts still can't read or write the app", () => {
  assert.equal(isTrustedRequest(headers({ host: "mentiq.vercel.app" }), { writes: false }), false);
  assert.equal(isTrustedRequest(headers({ host: "127.0.0.1:3000", origin: "https://evil.example" }), { writes: true }), false);
  assert.equal(isTrustedRequest(headers({ host: "127.0.0.1:3000", origin: "http://127.0.0.1:3000" }), { writes: true }), true);
});

test("the public page is static: no scripts, forms or app data, and says how to run Mentiq", () => {
  assert.doesNotMatch(LANDING_HTML, /<script|<form|<iframe/i);
  assert.match(LANDING_HTML, /npm start/);
  assert.match(LANDING_HTML, /git clone https:\/\/github\.com\/aayush-as69\/mentiq\.git/);
  assert.match(LANDING_CSP, /default-src 'none'/);
  assert.doesNotMatch(LANDING_CSP, /script-src/);
});
