import { getDemoSection } from "./demo-data.js";

const DEMO_TIMESTAMP = Date.UTC(2026, 0, 15, 9, 30, 0);

function hash32(value, salt) {
  let hash = (0x811c9dc5 ^ salt) >>> 0;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

export function stableDemoUuid(seed) {
  const compact = [0, 1, 2, 3]
    .map((salt) => hash32(String(seed), salt * 0x9e3779b1))
    .join("");
  const versioned = `${compact.slice(0, 12)}4${compact.slice(13)}`;
  const varianted = `${versioned.slice(0, 16)}8${versioned.slice(17)}`;
  return [
    varianted.slice(0, 8),
    varianted.slice(8, 12),
    varianted.slice(12, 16),
    varianted.slice(16, 20),
    varianted.slice(20, 32),
  ].join("-");
}

function safeSlug(value) {
  return (
    String(value)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "workspace"
  );
}

function createThread(sectionName, item, project = null) {
  const conversationId = stableDemoUuid(`${sectionName}:${item.id}`);
  const threadKey = `local:${conversationId}`;
  const itemKey = `codex:thread:${threadKey}`;
  const cwd = project ? `/Demo/${safeSlug(project.id)}` : "/Demo";

  const summary = {
    conversationId,
    forkedFromId: null,
    hostId: "local",
    createdAt: DEMO_TIMESTAMP,
    updatedAt: DEMO_TIMESTAMP,
    recencyAt: DEMO_TIMESTAMP,
    title: item.title,
    cwd,
    gitInfo: null,
    hasUnreadTurn: false,
    historyMode: "paginated",
    modelProvider: "openai",
    parentThreadId: null,
    mode: "default",
    threadStartKind: "default",
    source: "vscode",
    threadSource: null,
    threadRuntimeStatus: { type: "notLoaded" },
    workspaceKind: "project",
  };

  return {
    itemKey,
    threadKey,
    entry: {
      kind: "local",
      key: threadKey,
      catalogTitle: item.title,
      conversationId,
      cwd,
      gitBranch: "main",
      hostId: "local",
      source: "vscode",
      summary,
      workspaceKind: "project",
    },
    projectTitle: project?.title ?? null,
  };
}

function createBaseProjection(sectionName) {
  return {
    sectionName,
    keys: [],
    conversationByKey: new Map(),
    projectByKey: new Map(),
    codexProjectKindByThreadKey: new Map(),
    threadEntriesByKey: new Map(),
    projectTitleByThreadKey: new Map(),
    demoItemKeys: new Set(),
    demoConversationIds: new Set(),
    demoProjectIds: new Set(),
  };
}

function addThread(projection, thread, includeInTopLevelList) {
  projection.threadEntriesByKey.set(thread.threadKey, thread.entry);
  projection.projectTitleByThreadKey.set(
    thread.threadKey,
    thread.projectTitle,
  );
  projection.codexProjectKindByThreadKey.set(thread.threadKey, "local");
  projection.conversationByKey.set(thread.itemKey, {
    source: "codex",
    threadKey: thread.threadKey,
  });
  projection.demoItemKeys.add(thread.itemKey);
  projection.demoItemKeys.add(thread.threadKey);
  projection.demoConversationIds.add(thread.entry.conversationId);
  if (includeInTopLevelList) projection.keys.push(thread.itemKey);
}

export function createDemoProjection(sectionName) {
  const section = getDemoSection(sectionName);
  if (!section) return null;

  const projection = createBaseProjection(sectionName);
  if (section.kind === "threads") {
    for (const item of section.items) {
      addThread(projection, createThread(sectionName, item), true);
    }
    return projection;
  }

  for (const project of section.items) {
    const projectId = stableDemoUuid(`${sectionName}:${project.id}`);
    const projectKey = `codex:project:${projectId}`;
    const projectPath = `/Demo/${safeSlug(project.id)}`;
    const threadKeys = [];

    for (const task of project.tasks) {
      const thread = createThread(sectionName, task, project);
      addThread(projection, thread, false);
      threadKeys.push(thread.threadKey);
    }

    projection.keys.push(projectKey);
    projection.projectByKey.set(projectKey, {
      source: "codex",
      group: {
        gitRepos: [],
        isCodexWorktree: false,
        label: project.title,
        path: projectPath,
        projectCreatedAt: DEMO_TIMESTAMP,
        projectId,
        projectKind: "local",
        projectUpdatedAt: DEMO_TIMESTAMP,
        rootPaths: [projectPath],
        threadKeys,
      },
    });
    projection.demoItemKeys.add(projectKey);
    projection.demoProjectIds.add(projectId);
  }

  return projection;
}

export function getSidebarSectionName(props) {
  if (props?.threadContainerId === "pinned") return "Pinned";
  if (props?.threadContainerId === "chats") return "Recents";
  if (
    Array.isArray(props?.keys) &&
    props?.projectByKey instanceof Map &&
    props?.conversationByKey instanceof Map &&
    (props.keys.some((key) => String(key).startsWith("codex:project:")) ||
      (props.threadContainerId == null &&
        props.revealAllOnExpand === true))
  ) {
    return "Projects";
  }
  return null;
}

export function applyDemoProjection(props, projection) {
  return {
    ...props,
    allowCodexThreadProjectDrag: false,
    chatGptSource: null,
    codexProjectKindByThreadKey:
      projection.codexProjectKindByThreadKey,
    conversationByKey: projection.conversationByKey,
    customSectionDragEnabled: false,
    emptyState: null,
    expanded: true,
    forcedVisibleItemKey: null,
    hasMoreItems: false,
    isLoadingMore: false,
    keys: projection.keys,
    maxItems: projection.keys.length,
    onExpandedChange: undefined,
    onLoadMore: undefined,
    onOrderChange: undefined,
    paginationMode: undefined,
    projectByKey: projection.projectByKey,
    revealAllOnExpand: false,
  };
}
