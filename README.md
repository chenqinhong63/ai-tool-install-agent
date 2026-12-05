# AI 工具安装智能体

帮客户把 AI 工具装好、配好、验好的智能体。卖的不是教程，是“装好能用”的结果。

在线操作台（GitHub Pages）：https://chenqinhong63.github.io/ai-tool-install-agent/workbench/

## 首批支持的工具

| 工具 | 安装方式 | 验证 |
| --- | --- | --- |
| Claude Code | `npm install -g @anthropic-ai/claude-code` | `claude --version` |
| n8n | Docker 优先（端口 5678），没 Docker 走 npm | 打开 http://localhost:5678 |
| Cursor | 官网下载对应系统安装包 | 能打开、能登录 |

新工具按同一套“检测 → 安装 → 配置 → 验证”模板加，只需加一份插件配置。

## 交付形态

MVP 是远程会话引导：操作员用向日葵 / ToDesk 连客户电脑，客户全程看着、
随时能停。本地安装器是 V2。

## 怎么用

```bash
# 1. 检测客户机器环境（系统、Node、Docker、磁盘、网络）
node src/detection/detect.js

# 2. 看一遍将要执行的命令，不真装（给客户确认用）
node -e "require('./src/engine/template-engine.js').run('claude-code', {dryRun: true})"

# 3. 端到端测试
node tests/e2e-test.js
```

操作台是静态页，直接打开 `workbench/index.html`：
选工具 → 客户勾授权 → 一步步点着装 → 下载安装报告和验收清单。

## 安全红线

- 只装客户点头的工具；只从官方源下载（npm 官方、Docker Hub 官方镜像、Cursor 官网）
- 密码、API Key 一律客户自己填，智能体不碰、不存、不代填
- 某步失败就停下来、按回滚命令回滚，不硬重试、不绕过报错
- 报价均为建议价，最终收费由双方确认

## 价格（建议价，待用户定）

| 档位 | 价格 | 包含 |
| --- | --- | --- |
| 单工具安装 | ¥499 / 次 | 一个工具装好、配好、验好 + 安装报告 |
| 三工具全套 | ¥899 / 次 | Claude Code + n8n + Cursor 全套 |
| 年度维护 | ¥199 / 年 | 7 天兜底 + 一年内重装 |

## 文件结构

```
docs/                   数据模型、检测样本、测试报告、客户指南、报价话术
docs/tool-plugins/      三款工具的插件配置（YAML，人可读的源）
docs/templates/         7 天兜底说明模板
src/detection/          环境检测模块
src/engine/             四步模板引擎（detect → install → configure → verify）
src/plugins/            插件配置的 JSON 版（运行时加载，内容与 YAML 一致）
src/reporting/          安装报告、验收清单生成器
tests/                  端到端测试
workbench/              远程会话操作台（静态页）
```

## 已知未测

- Windows 10/11、macOS 下的真实安装未测（只有一台 Linux 测试机）
- 三款工具的真实环境安装未测，只测过 dryRun 和失败分支
- 没核实过的命令、版本号、下载链接在插件配置里标了“待核实”，共 43 处

## 许可证

MIT
