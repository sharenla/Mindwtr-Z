# Mindwtr Z

**An unofficial macOS fork of [Mindwtr](https://github.com/dongdongbh/Mindwtr), based on [v1.4.0](https://github.com/dongdongbh/Mindwtr/tree/v1.4.0).** A Chinese-language daily dashboard, expandable task rows and a separate local profile. Sync is disabled in this experimental build.

Mindwtr Z 是基于 Mindwtr 的非官方 macOS 分支。打开今日工作台，就能看到今天想完成的事、需要跟进的交付，以及每个项目下一步可以做什么。

![使用虚构工作室数据的今日工作台，第一项任务已展开](z-full/dashboard-demo.png)

## 主要改动

- **今日工作台**按今日焦点、今日待办、团队跟进和项目首行动分组。侧栏可展开领域并直接进入项目。
- **任务行**单击展开备注和详情，切换任务时上一条同步收起，双击进入编辑。星标固定在标题行右侧。开启系统「减少动态效果」时直接切换。
- **团队跟进**使用「跟进」标签，按日程和回顾日期筛选。**项目首行动**遵守项目顺序和可执行条件。
- **独立数据目录**使用单独的应用标识和 SQLite 数据库。此构建关闭同步、旧库迁移、系统日历、MCP、Local API 等集成。

## 构建与使用

在 macOS 上安装 Xcode Command Line Tools、Rust、CMake 和 [仓库指定版本的 Bun](.bun-version)。在仓库根目录执行以下命令。

```sh
bun install --filter mindwtr --filter @mindwtr/core --frozen-lockfile --ignore-scripts
bash z-full/build.sh
open "z-full/dist/Mindwtr Z Full.app"
```

构建产物使用本机临时签名，未经 Apple 公证。应用沿用上游图标，请通过 **Mindwtr Z Full** 名称辨认。首次使用建议先创建几条测试任务。截图和浏览器测试来自[虚构数据](apps/desktop/src/z/seed.ts)，无需导入任何个人任务。

[桌面版开发与测试](z-full/项目交接.md) · [早期 Swift 原型](z-mac/README.md) · [上游说明](README.upstream.md) · [上游中文说明](README_zh.md)

## 来源与许可

由 [sharenla](https://github.com/sharenla) 于 2026-12-29 整理发布。感谢 [dongdongbh 和 Mindwtr 贡献者](https://github.com/dongdongbh/Mindwtr/graphs/contributors)。本分支沿用 [GNU AGPL v3](LICENSE)。Mindwtr 名称及标志属于原项目，本分支由社区独立维护。官方版本和下载请访问 [mindwtr.app](https://mindwtr.app/)。

The default branch `z/macos` contains the fork's changes. The `main` branch is reserved for upstream code. This fork is independently maintained and is not an official Mindwtr release.
