# Mindwtr Z 1.0 · Mac 独立测试版

基于 Mindwtr v1.4.0（2d7e097）修改，2026-12-26。遵循仓库根目录 AGPL-3.0 许可。本分支在 apps/desktop/src/z 实现 React 工作台，直接复用 packages/core 的日期、任务排序和项目顺序逻辑，以 Swift 和 WKWebView 替代 Tauri 运行入口。仅用于本地验证，不含完整官方客户端的提醒、同步、导入、循环生成或 MCP 服务。采用本机临时签名，未公证。

## 使用

从个人应用程序启动 Mindwtr Z。首次自动生成 3 个领域、6 个项目和 20 条虚构任务。数据只保存在 ~/Library/Application Support/local.zane.mindwtrz/tasks.json。不要放入官方版数据。日期按首次启动当天生成，之后会自然到期。测试库文件以明文保存。

- 今天按焦点、个人待办、到期团队跟进分区。星标最多三项，独立团队入口显示当日应查和逾期事项。
- 按 ⌘N 新建、⌘F 搜索，点任务标题编辑。勾选后可从已完成恢复。项目视图中新建会自动关联该项目。
- 领域与项目旁的加号创建领域，悬停在领域名上方显示新增项目的加号。任务行固定显示归属与日期，红色表示已过期。
- 项目首行动按核心排序取各活跃项目第一条可执行个人任务。无可执行行动的项目不占行。不会把并行项目改成顺序项目。

## 复现

在独立的干净 checkout 根目录运行以下命令。需 Node、npm、Bun、Xcode Command Line Tools 和 Chrome。根目录已有 node_modules 时不要覆盖，另用干净目录。

```sh
(cd z-mac/deps && npm ci)
ln -s z-mac/deps/node_modules node_modules
node_modules/.bin/tsc -p z-mac
bun test apps/desktop/src/z/logic.test.ts
bash z-mac/bundle.sh
bash z-mac/build.sh
'z-mac/dist/Mindwtr Z.app/Contents/MacOS/MindwtrZ' --smoke-test
node z-mac/test.cjs
```

真实 WKWebView 测试在临时目录验证 20 条记录写入和读回、首页 8 行、36px 高度及脚本错误。浏览器测试使用独立临时上下文模拟持久化，覆盖焦点、跟进、首行动、编辑、完成与恢复、项目和领域新增、重载及请求检查。未连接官方版测试同步兼容性。
