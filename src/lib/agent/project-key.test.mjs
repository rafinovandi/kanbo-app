import assert from "node:assert/strict";
import test from "node:test";

import { matchesProjectKey, mcpEndpoint, projectKeyOf } from "./project-key.ts";

const projectA = "8acd80f2-837d-499d-869a-4a05d8d0e681";
const projectB = "1b2c3d4e-0000-4000-8000-000000000001";

test("project key is the first 8 characters of the project id", () => {
  assert.equal(projectKeyOf(projectA), "8acd80f2");
});

test("project key is lowercase even when the id is uppercase", () => {
  assert.equal(projectKeyOf(projectA.toUpperCase()), "8acd80f2");
});

test("Project key cocok", () => {
  assert.equal(matchesProjectKey("8acd80f2", projectA), true);
  assert.equal(matchesProjectKey("8ACD80F2", projectA), true);
});

test("Project key milik project lain", () => {
  assert.equal(matchesProjectKey(projectKeyOf(projectB), projectA), false);
  assert.equal(matchesProjectKey("8acd80f2", projectB), false);
});

test("Project key tidak valid: not hexadecimal", () => {
  assert.equal(matchesProjectKey("zzzzzzzz", "zzzzzzzz-0000"), false);
  assert.equal(matchesProjectKey("8acd80g2", "8acd80g2-0000"), false);
});

test("Project key tidak valid: wrong length", () => {
  assert.equal(matchesProjectKey("8acd80f", projectA), false);
  assert.equal(matchesProjectKey("8acd80f2a", projectA), false);
});

test("Project key tidak valid: empty", () => {
  assert.equal(matchesProjectKey("", projectA), false);
});

test("Ketiga tab memakai URL yang sama: endpoint carries the project key", () => {
  assert.equal(mcpEndpoint("https://kanbo.app", projectA), "https://kanbo.app/api/agent/mcp/8acd80f2");
});

test("Dua project tersambung ke Claude Chat: URLs differ per project", () => {
  assert.notEqual(mcpEndpoint("https://kanbo.app", projectA), mcpEndpoint("https://kanbo.app", projectB));
});
