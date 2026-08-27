function deepFreeze(value) {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
  for (const child of Object.values(value)) deepFreeze(child);
  return Object.freeze(value);
}

export const DEMO_SECTIONS = deepFreeze({
  Pinned: {
    kind: "threads",
    label: "演示置顶会话",
    items: [
      {
        id: "demo-pinned-presentation",
        title: "准备产品演示脚本",
        meta: "演示",
      },
    ],
  },
  Projects: {
    kind: "projects",
    label: "演示项目",
    items: [
      {
        id: "demo-project-atlas",
        title: "Atlas 工作台",
        open: true,
        tasks: [
          { id: "demo-task-onboarding", title: "梳理首次使用流程" },
          { id: "demo-task-overview", title: "优化数据概览页面" },
          { id: "demo-task-search", title: "完善搜索与筛选体验" },
          { id: "demo-task-empty-states", title: "检查关键路径空状态" },
          { id: "demo-task-demo-notes", title: "整理演示数据说明" },
        ],
      },
      {
        id: "demo-project-northstar",
        title: "Northstar 移动端",
        open: true,
        tasks: [
          { id: "demo-task-offline", title: "完善离线状态提示" },
          { id: "demo-task-contrast", title: "检查深色模式对比度" },
        ],
      },
      {
        id: "demo-project-launch-kit",
        title: "Launch Kit",
        open: false,
        tasks: [],
      },
    ],
  },
  Recents: {
    kind: "threads",
    label: "演示最近会话",
    items: [
      { id: "demo-recent-trends", title: "设计分析页的趋势对比", meta: "Codex" },
      { id: "demo-recent-navigation", title: "修复移动端导航间距", meta: "Codex" },
      { id: "demo-recent-empty-state", title: "为搜索结果补充空状态", meta: "Codex" },
      { id: "demo-recent-checklist", title: "整理 v2.4 发布检查清单", meta: "Codex" },
      { id: "demo-recent-keyboard", title: "优化设置页键盘操作", meta: "Codex" },
    ],
  },
});

export const DEMO_PROFILE = deepFreeze({
  displayName: "Alex Chen",
  isProfileAvailable: false,
  profileImageUrl: "https://cdn.auth0.com/avatars/ac.png",
});

export function getDemoSection(heading) {
  return DEMO_SECTIONS[heading] ?? null;
}

export function listDemoTitles() {
  const titles = [];
  for (const section of Object.values(DEMO_SECTIONS)) {
    for (const item of section.items) {
      titles.push(item.title);
      for (const task of item.tasks ?? []) titles.push(task.title);
    }
  }
  return titles;
}
