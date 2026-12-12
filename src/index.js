import {
  applyDemoProjection,
  createDemoProjection,
  getSidebarSectionName,
} from "./native-data.js";
import { DEMO_PROFILE } from "./demo-data.js";
import { applyProfileContentIfChanged } from "./profile-dom.js";
import { isDemoModeRendererLocation } from "./renderer-scope.js";

const RUNTIME_KEY = Symbol.for("codex-tweaks.demo-mode.runtime");
const LIST_WRAPPER_MARKER = Symbol.for(
  "codex-tweaks.demo-mode.native-list-wrapper",
);
const PROJECT_WRAPPER_MARKER = Symbol.for(
  "codex-tweaks.demo-mode.native-project-wrapper",
);
const ROOT_MARKER = "data-codex-tweaks-demo-mode";
const PROFILE_MARKER = "data-codex-tweaks-demo-profile";
const FIBER_PROPERTY_PREFIX = "__reactFiber$";
const SCAN_INTERVAL_MS = 5000;
const SECTION_NAMES = ["Pinned", "Projects", "Recents"];
const NOOP = () => {};

function isReactElement(value) {
  return (
    value != null &&
    typeof value === "object" &&
    "$$typeof" in value &&
    "type" in value &&
    value.props != null
  );
}

function cloneReactElement(element, props, type = element.type) {
  return { ...element, type, props };
}

function createReactElement(runtime, type, props) {
  return {
    $$typeof:
      runtime.reactElementType ?? Symbol.for("react.transitional.element"),
    type,
    key: null,
    ref: null,
    props,
  };
}

function mapReactTree(value, visitor) {
  if (Array.isArray(value)) {
    let changed = false;
    const mapped = value.map((child) => {
      const next = mapReactTree(child, visitor);
      changed ||= next !== child;
      return next;
    });
    return changed ? mapped : value;
  }
  if (!isReactElement(value)) return value;

  let element = value;
  const children = value.props.children;
  if (children !== undefined) {
    const mappedChildren = mapReactTree(children, visitor);
    if (mappedChildren !== children) {
      element = cloneReactElement(value, {
        ...value.props,
        children: mappedChildren,
      });
    }
  }
  return visitor(element) ?? element;
}

function getReactFiber(element) {
  if (!(element instanceof Element)) return null;
  const propertyName = Object.getOwnPropertyNames(element).find((name) =>
    name.startsWith(FIBER_PROPERTY_PREFIX),
  );
  return propertyName ? element[propertyName] : null;
}

function getFiberProps(fiber) {
  return fiber?.memoizedProps ?? fiber?.pendingProps ?? null;
}

function getFiberPair(fiber) {
  return [...new Set([fiber, fiber?.alternate].filter(Boolean))];
}

function isUnifiedSidebarFiber(fiber) {
  const props = getFiberProps(fiber);
  return (
    props != null &&
    typeof props === "object" &&
    "catalogPageScope" in props &&
    "catalogSourcesReady" in props &&
    "codexFeaturesAllowed" in props &&
    "sidebarMode" in props
  );
}

function findUnifiedSidebarFiber(fiber) {
  let candidate = fiber;
  while (candidate) {
    if (isUnifiedSidebarFiber(candidate)) return candidate;
    candidate = candidate.return;
  }
  return null;
}

function isSidebarListStateObject(value) {
  return (
    value != null &&
    typeof value === "object" &&
    typeof value.get === "function" &&
    typeof value.setLists === "function" &&
    value.readable != null
  );
}

function findRefreshHook(fiber) {
  for (const candidate of getFiberPair(fiber)) {
    let hook = candidate.memoizedState;
    while (hook) {
      if (
        typeof hook.queue?.dispatch === "function" &&
        (hook.memoizedState instanceof Map ||
          isSidebarListStateObject(hook.memoizedState))
      ) {
        return hook;
      }
      hook = hook.next;
    }
  }
  return null;
}

function refreshSidebar(fiber) {
  const hook = findRefreshHook(fiber);
  if (!hook) return false;
  try {
    const nextState =
      hook.memoizedState instanceof Map
        ? new Map(hook.memoizedState)
        : { ...hook.memoizedState };
    hook.queue.dispatch(nextState);
    return true;
  } catch (error) {
    console.warn(
      "[Codex Tweaks] 演示模式无法刷新原生侧栏；客户端内部结构可能已变化。",
      error,
    );
    return false;
  }
}

function mergeProjection(runtime, projection) {
  for (const [key, entry] of projection.threadEntriesByKey) {
    runtime.threadEntriesByKey.set(key, entry);
  }
  for (const [key, title] of projection.projectTitleByThreadKey) {
    runtime.projectTitleByThreadKey.set(key, title);
  }
  for (const key of projection.demoItemKeys) runtime.demoItemKeys.add(key);
  for (const id of projection.demoConversationIds) {
    runtime.demoConversationIds.add(id);
  }
  for (const id of projection.demoProjectIds) runtime.demoProjectIds.add(id);
}

function createRuntime() {
  const runtime = {
    projections: new Map(),
    threadEntriesByKey: new Map(),
    projectTitleByThreadKey: new Map(),
    demoItemKeys: new Set(),
    demoConversationIds: new Set(),
    demoProjectIds: new Set(),
    listWrappersByType: new WeakMap(),
    projectWrappersByType: new WeakMap(),
    renderRowWrappers: new WeakMap(),
    nativeThreadEntryComponent: null,
    nativeNestedThreadListComponent: null,
    reactElementType: null,
  };
  for (const sectionName of SECTION_NAMES) {
    const projection = createDemoProjection(sectionName);
    runtime.projections.set(sectionName, projection);
    mergeProjection(runtime, projection);
  }
  return runtime;
}

function findNativeProfileButton() {
  const marked = document.querySelector(`[${PROFILE_MARKER}]`);
  if (marked instanceof HTMLButtonElement) return marked;
  return [...document.querySelectorAll("button[aria-haspopup='menu']")].find(
    (button) =>
      button.querySelector("img") != null &&
      [...button.querySelectorAll("span")].some(
        (span) =>
          typeof span.className === "string" &&
          span.className.includes("truncate"),
      ),
  );
}

function findNativeProfileName(button) {
  return [...button.querySelectorAll("span")].find(
    (span) =>
      typeof span.className === "string" &&
      span.className.includes("truncate") &&
      span.children.length === 0,
  );
}

function applyDemoProfileDom(records) {
  const button = findNativeProfileButton();
  if (!button) return;
  const nameElement = findNativeProfileName(button);
  const imageElement = button.querySelector("img");
  if (!nameElement || !imageElement) return;

  let record = records.get(button);
  if (
    !record ||
    record.nameElement !== nameElement ||
    record.imageElement !== imageElement
  ) {
    record = {
      nameElement,
      imageElement,
      originalName: nameElement.textContent,
      originalImageSource: imageElement.getAttribute("src"),
    };
    records.set(button, record);
  } else {
    if (nameElement.textContent !== DEMO_PROFILE.displayName) {
      record.originalName = nameElement.textContent;
    }
    if (imageElement.getAttribute("src") !== DEMO_PROFILE.profileImageUrl) {
      record.originalImageSource = imageElement.getAttribute("src");
    }
  }

  applyProfileContentIfChanged(nameElement, imageElement, DEMO_PROFILE);
  if (!button.hasAttribute(PROFILE_MARKER)) {
    button.setAttribute(PROFILE_MARKER, "");
  }
}

function restoreDemoProfileDom(records) {
  for (const [button, record] of records) {
    if (record.nameElement.textContent === DEMO_PROFILE.displayName) {
      record.nameElement.textContent = record.originalName;
    }
    if (
      record.imageElement.getAttribute("src") ===
      DEMO_PROFILE.profileImageUrl
    ) {
      if (record.originalImageSource == null) {
        record.imageElement.removeAttribute("src");
      } else {
        record.imageElement.setAttribute("src", record.originalImageSource);
      }
    }
    button.removeAttribute(PROFILE_MARKER);
  }
  records.clear();
}

function decorateThreadRow(element, runtime) {
  const threadKey = element?.props?.threadKey;
  const entry = runtime.threadEntriesByKey.get(threadKey);
  if (!entry) return element;

  const props = {
    ...element.props,
    automationDisplayName: null,
    canPin: false,
    disableHoverCard: true,
    displayCwd: entry.cwd,
    entryFallback: entry,
    entry,
    hideRemoteHostEnvIcon: true,
    hideTimestamp: true,
    hoverCardProjectId: null,
    hoverCardProjectLabel:
      runtime.projectTitleByThreadKey.get(threadKey) ?? null,
    onActivateGroup: NOOP,
    onArchiveError: NOOP,
    onArchiveStart: NOOP,
    onArchiveSuccess: NOOP,
    onStartNewConversation: NOOP,
    secondaryContent: null,
    shortcutLabel: null,
    showPinActionOnHover: false,
    titlePrefix: null,
    titleSuffix: null,
  };
  return cloneReactElement(
    element,
    props,
    runtime.nativeThreadEntryComponent ?? element.type,
  );
}

function isDemoProjectElement(element, runtime) {
  return runtime.demoProjectIds.has(
    element?.props?.project?.group?.projectId,
  );
}

function hasDemoThreadKeys(props, runtime) {
  return (
    Array.isArray(props?.threadKeys) &&
    props.threadKeys.length > 0 &&
    props.threadKeys.every((key) => runtime.threadEntriesByKey.has(key))
  );
}

function shouldWrapProjectPipeline(element, runtime) {
  if (typeof element?.type !== "function") return false;
  if (element.type[PROJECT_WRAPPER_MARKER]) return false;
  const props = element.props;
  const demoGroup = runtime.demoProjectIds.has(props?.group?.projectId);

  return (
    (demoGroup &&
      (("activeProjectId" in props && "allowThreadReorder" in props) ||
        ("allowReorder" in props && "projectRowBehavior" in props))) ||
    (hasDemoThreadKeys(props, runtime) &&
      ("allowThreadDnd" in props || "rowOptions" in props))
  );
}

function adaptProjectPipelineProps(props, runtime) {
  let adapted = props;
  if (runtime.demoProjectIds.has(props?.group?.projectId)) {
    adapted = {
      ...adapted,
      activeProjectId: null,
      allowReorder: false,
      allowThreadReorder: false,
      showProjectHoverCard: false,
      showProjectPinAction: false,
    };
  }
  if (hasDemoThreadKeys(props, runtime)) {
    adapted = {
      ...adapted,
      allowThreadDnd: false,
      catalogPageScope: null,
      currentThreadKey: null,
      dropIndicatorTarget: null,
      expanded: true,
      isLoading: false,
      maxItems: props.threadKeys.length,
      onExpandedChange: undefined,
      paginationDropTargetRef: null,
      paginationMode: undefined,
      rowOptions: props.rowOptions
        ? {
            ...props.rowOptions,
            canPin: false,
            disableHoverCard: true,
            hideRemoteHostEnvIcon: true,
            hideTimestamp: true,
            onActivateGroup: NOOP,
            onStartNewConversation: NOOP,
            secondaryContent: null,
            showPinActionOnHover: false,
          }
        : props.rowOptions,
    };
  }
  return adapted;
}

function isProjectThreadSourceProps(props, runtime) {
  return (
    hasDemoThreadKeys(props, runtime) &&
    props?.group != null &&
    typeof props.startNewConversation === "function" &&
    "allowThreadDnd" in props
  );
}

function renderDemoProjectThreads(props, runtime) {
  const component = runtime.nativeNestedThreadListComponent;
  if (!component) return null;
  const group = props.group;
  const locationId = `${props.locationIdPrefix ?? "unified-project"}:${group.projectId}`;
  const listProps = {
    threadKeys: props.threadKeys,
    catalogPageScope: null,
    ariaLabel: `${group.label} 的演示聊天`,
    itemWrapper: undefined,
    emptyState: null,
    dropIndicatorTarget: null,
    maxItems: props.threadKeys.length,
    expanded: true,
    onExpandedChange: undefined,
    paginationDropTargetRef: null,
    paginationMode: undefined,
    rowOptions: {
      canPin: false,
      disableHoverCard: true,
      floatStatusIconsEnd: true,
      hideRemoteHostEnvIcon: true,
      hideTimestamp: true,
      isGrouped: true,
      locationId,
      onActivateGroup: NOOP,
      onStartNewConversation: NOOP,
      secondaryContent: null,
      showPinActionOnHover: false,
    },
  };
  return createReactElement(
    runtime,
    getProjectWrapper(component, runtime),
    listProps,
  );
}

function getRenderRowWrapper(renderRow, runtime) {
  let wrapper = runtime.renderRowWrappers.get(renderRow);
  if (wrapper) return wrapper;

  wrapper = function codexTweaksDemoRenderRow(...args) {
    const row = Reflect.apply(renderRow, this, args);
    if (isReactElement(row)) runtime.reactElementType ??= row.$$typeof;
    return mapReactTree(row, (element) => {
      const decoratedThread = decorateThreadRow(element, runtime);
      if (decoratedThread !== element) return decoratedThread;
      if (!isDemoProjectElement(element, runtime)) return element;
      return cloneReactElement(
        element,
        element.props,
        getProjectWrapper(element.type, runtime),
      );
    });
  };
  runtime.renderRowWrappers.set(renderRow, wrapper);
  return wrapper;
}

function decorateNativeTree(value, runtime) {
  return mapReactTree(value, (element) => {
    let next = decorateThreadRow(element, runtime);
    if (next !== element) return next;

    if (typeof element.props?.renderRow === "function") {
      next = cloneReactElement(element, {
        ...element.props,
        renderRow: getRenderRowWrapper(element.props.renderRow, runtime),
      });
    }
    if (shouldWrapProjectPipeline(next, runtime)) {
      next = cloneReactElement(
        next,
        next.props,
        getProjectWrapper(next.type, runtime),
      );
    }
    return next;
  });
}

function getProjectWrapper(component, runtime) {
  let wrapper = runtime.projectWrappersByType.get(component);
  if (wrapper) return wrapper;

  wrapper = function codexTweaksDemoNativeProject(props, ...rest) {
    if (isProjectThreadSourceProps(props, runtime)) {
      const demoThreads = renderDemoProjectThreads(props, runtime);
      if (demoThreads) return demoThreads;
    }
    const output = Reflect.apply(
      component,
      this,
      [adaptProjectPipelineProps(props, runtime), ...rest],
    );
    return decorateNativeTree(output, runtime);
  };
  Object.defineProperty(wrapper, PROJECT_WRAPPER_MARKER, {
    value: component,
  });
  runtime.projectWrappersByType.set(component, wrapper);
  return wrapper;
}

function getListWrapper(component, runtime) {
  let wrapper = runtime.listWrappersByType.get(component);
  if (wrapper) return wrapper;

  wrapper = function codexTweaksDemoNativeSidebarList(props, ...rest) {
    const sectionName = getSidebarSectionName(props);
    const projection = runtime.projections.get(sectionName);
    if (!projection) return Reflect.apply(component, this, [props, ...rest]);

    const output = Reflect.apply(
      component,
      this,
      [applyDemoProjection(props, projection), ...rest],
    );
    return decorateNativeTree(output, runtime);
  };
  Object.defineProperty(wrapper, LIST_WRAPPER_MARKER, {
    value: component,
  });
  runtime.listWrappersByType.set(component, wrapper);
  return wrapper;
}

function findSidebarListFibers() {
  const fibers = new Set();
  let sidebarFiber = null;
  for (const element of document.querySelectorAll(
    "[data-app-action-sidebar-thread-row], " +
      "[data-app-action-sidebar-project-row], [role='listitem']",
  )) {
    let fiber = getReactFiber(element);
    let remainingDepth = 96;
    while (fiber && remainingDepth > 0) {
      if (
        typeof fiber.type === "function" &&
        getSidebarSectionName(getFiberProps(fiber))
      ) {
        fibers.add(fiber);
      }
      sidebarFiber ??= findUnifiedSidebarFiber(fiber);
      fiber = fiber.return;
      remainingDepth -= 1;
    }
  }
  return { fibers, sidebarFiber };
}

function findNativeThreadEntryComponent() {
  for (const element of document.querySelectorAll(
    "[data-app-action-sidebar-thread-row]",
  )) {
    let fiber = getReactFiber(element);
    let remainingDepth = 24;
    while (fiber && remainingDepth > 0) {
      const props = getFiberProps(fiber);
      if (
        typeof fiber.type === "function" &&
        props?.entry != null &&
        typeof props.entry === "object" &&
        "locationId" in props &&
        "isPinned" in props
      ) {
        return fiber.type;
      }
      fiber = fiber.return;
      remainingDepth -= 1;
    }
  }
  return null;
}

function findNativeNestedThreadListComponent() {
  for (const projectRow of document.querySelectorAll(
    "[data-app-action-sidebar-project-row]",
  )) {
    const projectItem = projectRow.closest("[role='listitem']");
    const threadRow = projectItem?.querySelector(
      "[data-app-action-sidebar-thread-row]",
    );
    let fiber = getReactFiber(threadRow);
    let remainingDepth = 48;
    while (fiber && remainingDepth > 0) {
      const props = getFiberProps(fiber);
      if (
        typeof fiber.type === "function" &&
        Array.isArray(props?.threadKeys) &&
        props?.rowOptions != null &&
        typeof props.rowOptions === "object"
      ) {
        return fiber.type;
      }
      fiber = fiber.return;
      remainingDepth -= 1;
    }
  }
  return null;
}

function getSidebarItemKey(element) {
  let fiber = getReactFiber(element);
  let remainingDepth = 36;
  while (fiber && remainingDepth > 0) {
    for (const props of [fiber.memoizedProps, fiber.pendingProps]) {
      if (typeof props?.item === "string") return props.item;
    }
    fiber = fiber.return;
    remainingDepth -= 1;
  }
  return null;
}

function isDemoInteractionTarget(target, runtime) {
  if (!(target instanceof Element)) return false;
  if (target.closest(`[${PROFILE_MARKER}]`)) return true;
  const threadRow = target.closest(
    "[data-app-action-sidebar-thread-row]",
  );
  const conversationId = threadRow?.getAttribute(
    "data-app-action-sidebar-thread-id",
  );
  if (runtime.demoConversationIds.has(conversationId)) return true;

  const item = target.closest("[role='listitem']");
  const itemKey = getSidebarItemKey(item);
  return runtime.demoItemKeys.has(itemKey);
}

function blockDemoInteraction(event, runtime) {
  if (
    event.type === "keydown" &&
    event.key !== "Enter" &&
    event.key !== " "
  ) {
    return;
  }
  const target = event.target;
  const projectRow =
    target instanceof Element
      ? target.closest("[data-app-action-sidebar-project-row]")
      : null;
  const projectId = projectRow?.getAttribute(
    "data-app-action-sidebar-project-id",
  );
  const isProjectToggle =
    runtime.demoProjectIds.has(projectId) &&
    (event.type === "click" || event.type === "keydown") &&
    !target.closest("button, a");
  if (isProjectToggle) return;
  if (!isDemoInteractionTarget(target, runtime)) return;
  event.preventDefault();
  event.stopPropagation();
  event.stopImmediatePropagation();
}

export function activate({ root, onCleanup }) {
  if (!isDemoModeRendererLocation(window.location.href) || !document.body) return;

  const runtimeHost = document.documentElement;
  runtimeHost[RUNTIME_KEY]?.cleanup?.();

  const runtime = createRuntime();
  const patchedFiberTypes = new Map();
  const profileRecords = new Map();
  let activeSidebarFiber = null;
  let disposed = false;
  let scanQueued = false;

  const restorePatchedFibers = (refresh) => {
    let changed = false;
    for (const [fiber, originalType] of patchedFiberTypes) {
      if (fiber?.type?.[LIST_WRAPPER_MARKER] !== originalType) continue;
      fiber.type = originalType;
      changed = true;
    }
    patchedFiberTypes.clear();
    if (changed && refresh && activeSidebarFiber) {
      refreshSidebar(activeSidebarFiber);
    }
  };

  const scan = () => {
    scanQueued = false;
    if (disposed) return;

    runtimeHost.setAttribute(ROOT_MARKER, "");
    applyDemoProfileDom(profileRecords);
    runtime.nativeThreadEntryComponent ??=
      findNativeThreadEntryComponent();
    runtime.nativeNestedThreadListComponent ??=
      findNativeNestedThreadListComponent();
    const { fibers, sidebarFiber } = findSidebarListFibers();
    activeSidebarFiber = sidebarFiber ?? activeSidebarFiber;
    let changed = false;

    for (const fiber of fibers) {
      for (const candidate of getFiberPair(fiber)) {
        const originalType =
          candidate.type?.[LIST_WRAPPER_MARKER] ?? candidate.type;
        if (typeof originalType !== "function") continue;
        const wrapper = getListWrapper(originalType, runtime);
        if (!patchedFiberTypes.has(candidate)) {
          patchedFiberTypes.set(candidate, originalType);
        }
        if (candidate.type === wrapper) continue;
        candidate.type = wrapper;
        changed = true;
      }
    }

    if (changed && activeSidebarFiber) refreshSidebar(activeSidebarFiber);
  };

  const queueScan = () => {
    if (disposed || scanQueued) return;
    scanQueued = true;
    queueMicrotask(scan);
  };

  const eventTypes = [
    "pointerdown",
    "click",
    "auxclick",
    "dblclick",
    "contextmenu",
    "keydown",
  ];
  const onInteraction = (event) => blockDemoInteraction(event, runtime);
  for (const eventType of eventTypes) {
    document.addEventListener(eventType, onInteraction, true);
  }

  const observer = new MutationObserver(queueScan);
  observer.observe(document.body, {
    attributes: true,
    attributeFilter: ["src"],
    characterData: true,
    childList: true,
    subtree: true,
  });
  const scanInterval = window.setInterval(queueScan, SCAN_INTERVAL_MS);

  const cleanup = () => {
    if (disposed) return;
    disposed = true;
    observer.disconnect();
    window.clearInterval(scanInterval);
    for (const eventType of eventTypes) {
      document.removeEventListener(eventType, onInteraction, true);
    }
    restorePatchedFibers(true);
    restoreDemoProfileDom(profileRecords);
    runtimeHost.removeAttribute(ROOT_MARKER);
    if (runtimeHost[RUNTIME_KEY]?.cleanup === cleanup) {
      delete runtimeHost[RUNTIME_KEY];
    }
    void root;
  };

  runtimeHost[RUNTIME_KEY] = { cleanup };
  onCleanup(cleanup);
  scan();
}
