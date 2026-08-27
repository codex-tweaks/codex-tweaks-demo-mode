import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("./index.js", import.meta.url), "utf8");

test("renders through Codex React components without authored UI or styles", () => {
  assert.doesNotMatch(source, /import\s+["']\.\/style\.css["']/);
  assert.doesNotMatch(source, /document\.createElement/);
  assert.doesNotMatch(source, /cloneNode\(/);
  assert.doesNotMatch(source, /innerHTML\s*=/);
  assert.doesNotMatch(source, /className\s*:\s*["'`]/);
  assert.match(source, /applyDemoProjection\(props, projection\)/);
  assert.match(source, /entryFallback: entry/);
  assert.match(source, /nativeThreadEntryComponent \?\? element\.type/);
  assert.match(source, /renderDemoProjectThreads\(props, runtime\)/);
  assert.match(source, /nativeNestedThreadListComponent/);
  assert.match(source, /applyDemoProfileDom\(profileRecords\)/);
  assert.match(source, /applyProfileContentIfChanged/);
  assert.match(source, /findNativeProfileButton/);
  assert.match(source, /DEMO_PROFILE\.profileImageUrl/);
});

test("patches the native sidebar data component rather than copying DOM", () => {
  assert.match(source, /getSidebarSectionName\(getFiberProps\(fiber\)\)/);
  assert.match(source, /codexTweaksDemoNativeSidebarList/);
  assert.match(source, /Reflect\.apply\(\s*component/);
  assert.match(source, /decorateNativeTree\(output, runtime\)/);
});

test("neutralizes navigation and destructive actions for demo records", () => {
  assert.match(source, /demoConversationIds/);
  assert.match(source, /demoItemKeys/);
  assert.match(source, /event\.preventDefault\(\)/);
  assert.match(source, /event\.stopImmediatePropagation\(\)/);
  assert.match(source, /onArchiveStart: NOOP/);
  assert.match(source, /disableHoverCard: true/);
  assert.match(source, /isProjectToggle/);
  assert.match(source, /PROFILE_MARKER/);
  assert.match(source, /"pointerdown"/);
});

test("survives remounts and restores original React component types", () => {
  assert.match(source, /new MutationObserver\(queueScan\)/);
  assert.match(source, /window\.setInterval\(queueScan, SCAN_INTERVAL_MS\)/);
  assert.match(source, /observer\.disconnect\(\)/);
  assert.match(source, /restorePatchedFibers\(true\)/);
  assert.match(source, /restoreDemoProfileDom\(profileRecords\)/);
  assert.match(source, /fiber\.type = originalType/);
  assert.match(source, /onCleanup\(cleanup\)/);
});
