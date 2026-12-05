# 通用四步模板 — 数据结构定义

> 本文件为 TASK-A1 交付物，定义 ToolDefinition、StepDefinition、InstallResult
> 三个数据结构。四步固定为 detect → install → configure → verify。

---

## 一、ToolDefinition

描述一款待安装工具的完整元信息。

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `tool_id` | `string` | 必填 | 工具唯一标识，如 `claude-code`、`n8n`、`cursor` |
| `name` | `string` | 必填 | 工具显示名称，用于向客户展示 |
| `category` | `enum` | 必填 | 取值：`cli` / `desktop` / `server` |
| `install_method` | `enum` | 必填 | 取值：`npm` / `docker` / `download` |
| `prerequisites` | `Prerequisite[]` | 必填 | 前置条件列表 |
| `steps` | `StepDefinition[]` | 必填 | 四步配置，顺序固定为 1-4 |
| `rollback_command` | `string` | 必填 | 全局回滚命令 |
| `status` | `string` | 必填 | 全量核实后置 `verified`；未核实字段标注 `待核实` |

### Prerequisite 子结构

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `name` | `string` | 必填 | 前置条件名称，如 `Node.js`、`Docker` |
| `min_version` | `string` | 必填 | 最低版本要求；未核实时写 `待核实` |
| `check_command` | `string` | 必填 | 检测该条件是否满足的命令 |

### 字段正反示例

```yaml
# 正例
tool_id: "claude-code"
name: "Claude Code"
category: "cli"
install_method: "npm"
prerequisites:
  - name: "Node.js"
    min_version: "18.x"
    check_command: "node --version"
steps: []                  # 在完整配置中必须填充四步 StepDefinition
rollback_command: "npm uninstall -g @anthropic-ai/claude-code"
status: "待核实"           # Node.js 最低版本尚未确认

# 反例
tool_id: "Claude Code"     # ❌ 含空格，应使用小写连字符
name: 12345                 # ❌ 非字符串
category: "unknown"         # ❌ 不在枚举范围内
install_method: "brew"      # ❌ 不在枚举范围内
prerequisites: []           # ❌ 不能为空，Claude Code 依赖 Node.js
rollback_command: ""        # ❌ 不能为空字符串
```

---

## 二、StepDefinition

四步中每一步的详细定义，顺序固定：1=detect、2=install、3=configure、4=verify。

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `order` | `int` | 必填 | 步骤序号：1 / 2 / 3 / 4 |
| `step_type` | `string` | 必填 | 取值：`detect` / `install` / `configure` / `verify`，须与 order 对应 |
| `name` | `string` | 必填 | 步骤可读名称 |
| `description` | `string` | 必填 | 步骤目的简述 |
| `command` | `string` | 可选 | 要执行的命令；无命令的步骤写 `待核实` |
| `expected_output` | `string` | 必填 | 成功时应出现的输出特征 |
| `failure_action` | `string` | 必填 | 取值：`stop` / `retry_once` / `fallback` |
| `fallback` | `string[]` | 可选 | fallback 时的备选操作列表；failure_action 为 fallback 时必填 |
| `rollback_command` | `string` | 可选 | 本步骤失败后的回滚命令；不需要时写 `无` |

### 字段正反示例

```yaml
# 正例（Claude Code detect 步骤）
order: 1
step_type: "detect"
name: "检测 Node.js 环境"
description: "检查客户机器是否已安装 Node.js 且版本满足要求"
command: "node --version && npm --version"
expected_output: "v18.x 或更高版本"
failure_action: "stop"
fallback: []
rollback_command: "无"

# 反例
order: 1
step_type: "install"           # ❌ 与 order 1 不匹配
expected_output: ""            # ❌ 不能为空；必须有明确的成功标志
failure_action: "ignore"       # ❌ 不在允许枚举值内
rollback_command: null         # ❌ 应为字符串；不需要时写"无"
```

---

## 三、InstallResult

单款工具安装完成后的结果记录。

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `tool_id` | `string` | 必填 | 与 ToolDefinition.tool_id 对应 |
| `tool_name` | `string` | 必填 | 工具显示名称 |
| `success` | `boolean` | 必填 | 整体是否成功 |
| `completed_at_step` | `int` | 必填 | 成功填 4；失败填停在的步骤序号 |
| `output` | `string` | 必填 | 关键命令的实际输出（截取有效部分） |
| `error` | `string` | 可选 | 错误信息；成功时写 `无` |
| `rollback_executed` | `boolean` | 必填 | 是否执行了回滚 |
| `notes` | `string` | 可选 | 额外备注 |

### 字段正反示例

```yaml
# 正例（成功）
tool_id: "claude-code"
tool_name: "Claude Code"
success: true
completed_at_step: 4
output: "claude-code 0.15.0"
error: "无"
rollback_executed: false
notes: "Node.js v20.10.0 满足要求，安装无报错"

# 正例（失败，install 步骤）
tool_id: "claude-code"
tool_name: "Claude Code"
success: false
completed_at_step: 2
output: ""
error: "npm ERR! network timeout at https://registry.npmjs.org/"
rollback_executed: false
notes: "客户网络无法连接 npm 官方源，待确认是否切换国内镜像"

# 反例
tool_id: "claude-code"            # ❌ 缺失 tool_name
success: "true"                   # ❌ 应为布尔值，非字符串
completed_at_step: "step 4"       # ❌ 应为整数
error: null                       # ❌ 应为字符串；成功时写"无"
```

---

## 四、四步流程与数据结构映射

| 步骤 | 顺序 | 关键字段 | 成功标志 | 失败处理 | 回滚 |
|------|------|---------|---------|---------|------|
| **Detect** | 1 | StepDefinition.command 为检测命令 | 前置条件全部满足 | stop；输出缺失项，等待客户确认 | 无 |
| **Install** | 2 | StepDefinition.command 为安装命令 | 命令无报错，版本命令可出版本号 | stop；输出错误日志 + 回滚命令 | 各工具独立回滚 |
| **Configure** | 3 | StepDefinition.command 为配置命令 | 配置文件写入成功 | stop；备份旧文件后恢复 | 恢复备份文件 |
| **Verify** | 4 | StepDefinition.command 为验证命令 | 命令通过 / 页面可访问 / 应用可启动 | stop；报告原因 | 回滚到 install 前状态（卸载工具） |

> 每步失败均立即停止后续步骤，不跳过、不静默重试超过一次（constitution 原则四）。
