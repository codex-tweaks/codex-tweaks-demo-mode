import test from "node:test";
import assert from "node:assert/strict";

import {
  DEMO_PROFILE,
  DEMO_SECTIONS,
  getDemoSection,
  listDemoTitles,
} from "./demo-data.js";

test("provides synthetic replacements for every private sidebar section", () => {
  assert.deepEqual(Object.keys(DEMO_SECTIONS), ["Pinned", "Projects", "Recents"]);
  assert.equal(getDemoSection("Projects").kind, "projects");
  assert.equal(getDemoSection("Recents").kind, "threads");
  assert.equal(getDemoSection("Unknown"), null);
});

test("keeps all demo titles unique and presentation-ready", () => {
  const titles = listDemoTitles();
  assert.equal(new Set(titles).size, titles.length);
  assert.ok(titles.length >= 12);
  assert.ok(titles.every((title) => typeof title === "string" && title.trim()));
});

test("freezes demo data so runtime code cannot drift between reinjections", () => {
  assert.ok(Object.isFrozen(DEMO_SECTIONS));
  assert.ok(Object.isFrozen(DEMO_SECTIONS.Projects.items));
  assert.ok(Object.isFrozen(DEMO_SECTIONS.Projects.items[0].tasks));
  assert.ok(Object.isFrozen(DEMO_PROFILE));
});

test("provides a synthetic profile rendered by the native Codex avatar", () => {
  assert.equal(DEMO_PROFILE.displayName, "Alex Chen");
  assert.equal(
    DEMO_PROFILE.profileImageUrl,
    "https://cdn.auth0.com/avatars/ac.png",
  );
  assert.equal(DEMO_PROFILE.isProfileAvailable, false);
});
