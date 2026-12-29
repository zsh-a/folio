export const flowTemplate = {
  nodes: [
    { id: "start", label: "开始", type: "ellipse" },
    { id: "input", backgroundColor: "#e8edf5", strokeColor: "#283e5a", label: "收集信息" },
    {
      id: "decision",
      backgroundColor: "#ffe5b5",
      strokeColor: "#283e5a",
      label: "满足条件？",
      type: "diamond",
    },
    { id: "action", label: "执行并记录" },
    { id: "review", backgroundColor: "#f0eafb", strokeColor: "#283e5a", label: "补充信息" },
  ],
  edges: [
    { id: "e1", source: "start", target: "input" },
    { id: "e2", source: "input", target: "decision" },
    { id: "e3", source: "decision", target: "action", label: "是" },
    { id: "e4", source: "decision", target: "review", label: "否" },
    { id: "e5", source: "review", target: "input" },
  ],
  direction: "RIGHT",
};
export const architectureTemplate = {
  nodes: [
    {
      id: "browser",
      backgroundColor: "#e9efff",
      strokeColor: "#283e5a",
      label: "浏览器\n交互与展示",
    },
    {
      id: "worker",
      backgroundColor: "#ccdeff",
      strokeColor: "#283e5a",
      label: "Worker\n计算与处理",
    },
    {
      id: "storage",
      backgroundColor: "#ffe3be",
      strokeColor: "#283e5a",
      label: "本地存储\n文件与索引",
    },
    { id: "data", backgroundColor: "#e9efff", strokeColor: "#283e5a", label: "数据源\n查询与获取" },
  ],
  edges: [
    { id: "request", source: "browser", target: "worker", label: "任务" },
    { id: "persist", source: "worker", target: "storage", label: "读写" },
    { id: "fetch", source: "data", target: "worker", label: "数据" },
  ],
  direction: "RIGHT",
};
export const mermaidExample =
  "flowchart LR\n  browser[浏览器] --> worker[Worker]\n  worker --> storage[本地存储]\n  data[数据源] --> worker";
