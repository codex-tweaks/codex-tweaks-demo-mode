import test from "node:test";
import assert from "node:assert/strict";

import {
  applyDemoProjection,
  createDemoProjection,
  getSidebarSectionName,
  stableDemoUuid,
} from "./native-data.js";

test("builds deterministic synthetic Codex identifiers", () => {
  const first = stableDemoUuid("demo-thread");
  const second = stableDemoUuid("demo-thread");
  assert.equal(first, second);
  assert.match(
    first,
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/,
  );
});

test("replaces recent conversations with five complete synthetic Codex rows", () => {
  const projection = createDemoProjection("Recents");
  assert.equal(projection.keys.length, 5);
  assert.equal(projection.conversationByKey.size, 5);
  assert.equal(projection.threadEntriesByKey.size, 5);
  assert.ok(
    projection.keys.every((key) => key.startsWith("codex:thread:local:")),
  );
  assert.ok(
    [...projection.threadEntriesByKey.values()].every(
      (entry) =>
        entry.cwd === "/Demo" &&
        entry.source === "vscode" &&
        entry.summary.title === entry.catalogTitle &&
        entry.summary.createdAt > 0,
    ),
  );
});

test("creates two populated demo projects and one native empty project", () => {
  const projection = createDemoProjection("Projects");
  assert.equal(projection.keys.length, 3);
  assert.equal(projection.projectByKey.size, 3);
  assert.equal(projection.threadEntriesByKey.size, 7);

  const projects = [...projection.projectByKey.values()];
  assert.deepEqual(
    projects.map((project) => project.group.threadKeys.length),
    [5, 2, 0],
  );
  for (const project of projects) {
    assert.match(project.group.path, /^\/Demo\//);
    assert.deepEqual(project.group.gitRepos, []);
    assert.ok(
      project.group.threadKeys.every((key) =>
        projection.threadEntriesByKey.has(key),
      ),
    );
  }
});

test("projection input contains no private records and disables native pagination", () => {
  const privateKey = "codex:thread:local:private-record";
  const input = {
    threadContainerId: "chats",
    keys: [privateKey],
    conversationByKey: new Map([[privateKey, { source: "codex" }]]),
    projectByKey: new Map(),
    hasMoreItems: true,
    isLoadingMore: true,
  };
  const projection = createDemoProjection("Recents");
  const result = applyDemoProjection(input, projection);

  assert.equal(result.keys.includes(privateKey), false);
  assert.equal(result.conversationByKey.has(privateKey), false);
  assert.equal(result.hasMoreItems, false);
  assert.equal(result.isLoadingMore, false);
  assert.equal(result.chatGptSource, null);
  assert.equal(result.maxItems, 5);
});

test("recognizes the three native sidebar list contracts", () => {
  const maps = { conversationByKey: new Map(), projectByKey: new Map() };
  assert.equal(
    getSidebarSectionName({ ...maps, threadContainerId: "pinned" }),
    "Pinned",
  );
  assert.equal(
    getSidebarSectionName({ ...maps, threadContainerId: "chats" }),
    "Recents",
  );
  assert.equal(
    getSidebarSectionName({
      ...maps,
      keys: [],
      revealAllOnExpand: true,
      threadContainerId: undefined,
    }),
    "Projects",
  );
});
