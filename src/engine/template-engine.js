#!/usr/bin/env node
// ---------------------------------------------------------------------------
// AI 工具安装智能体 — 四步模板引擎
//
// 接口：
//   loadPlugin(toolId)      → ToolDefinition 对象（从 src/plugins/*.json 加载）
//   run(toolId, {dryRun})   → InstallResult  对象（执行四步流程）
//
// 执行顺序：detect → install → configure → verify
// 每步成功才进下一步；某步失败则立即停止、执行回滚、返回 InstallResult。
// dryRun=true 时只打印命令，不执行。
//
// 依赖：仅 Node.js 内置模块（child_process / path / fs）。
// ---------------------------------------------------------------------------

const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

// ─── 数据路径 ────────────────────────────────────────────────────────────────

const PLUGIN_DIR = path.join(__dirname, '..', 'plugins');

// ─── 公共类型 ────────────────────────────────────────────────────────────────

/**
 * @typedef {Object} PluginConfig
 * @property {string}  tool_id
 * @property {string}  name
 * @property {string}  category
 * @property {string}  install_method
 * @property {Object[]} prerequisites
 * @property {Object[]} steps
 * @property {string}  rollback_command
 * @property {string}  notes
 */

/**
 * @typedef {Object} StepResult
 * @property {number}  order
 * @property {string}  step_type
 * @property {string}  name
 * @property {boolean} ok
 * @property {string}  detail
 * @property {string}  command
 * @property {string|null} output
 * @property {string|null} error
 */

/**
 * @typedef {Object} InstallResult
 * @property {string}       tool_id
 * @property {string}       tool_name
 * @property {boolean}      success
 * @property {number}       completed_at_step
 * @property {StepResult[]} step_results
 * @property {boolean}      rollback_executed
 * @property {string|null}  rollback_output
 * @property {string|null}  error
 */

// ─── loadPlugin ─────────────────────────────────────────────────────────────

/**
 * 从 src/plugins/{toolId}.json 加载插件配置。
 * @param {string} toolId
 * @returns {PluginConfig}
 */
function loadPlugin(toolId) {
  const filePath = path.join(PLUGIN_DIR, `${toolId}.json`);
  if (!fs.existsSync(filePath)) {
    throw new Error(`插件文件不存在：${filePath}`);
  }
  const raw = fs.readFileSync(filePath, 'utf8');
  const config = JSON.parse(raw);

  // 基本校验
  const requiredTop = ['tool_id', 'name', 'steps', 'rollback_command'];
  for (const key of requiredTop) {
    if (!(key in config)) {
      throw new Error(`插件 ${toolId} 缺少必填字段：${key}`);
    }
  }
  if (!Array.isArray(config.steps) || config.steps.length !== 4) {
    throw new Error(`插件 ${toolId} 必须包含 4 个步骤，当前：${config.steps.length}`);
  }
  const expectedTypes = ['detect', 'install', 'configure', 'verify'];
  for (let i = 0; i < 4; i++) {
    const step = config.steps[i];
    if (step.step_type !== expectedTypes[i]) {
      throw new Error(
        `插件 ${toolId} 步骤 ${i + 1} step_type 应为 '${expectedTypes[i]}'，实际为 '${step.step_type}'`
      );
    }
  }
  return config;
}

// ─── 命令执行 ────────────────────────────────────────────────────────────────

/**
 * 执行单步命令，返回结果。
 * @param {string}  command
 * @param {boolean} dryRun
 * @returns {{ output: string|null, error: string|null, exitCode: number }}
 */
function executeCommand(command, dryRun) {
  if (dryRun) {
    return { output: `[dryRun] 将执行命令：${command}`, error: null, exitCode: 0 };
  }

  try {
    const output = execSync(command, {
      encoding: 'utf8',
      timeout: 60_000,
      stdio: ['pipe', 'pipe', 'stdout'],
    }).trim();
    return { output, error: null, exitCode: 0 };
  } catch (err) {
    const stderr = err.stderr ? err.stderr.toString().trim() : '';
    const stdout = err.stdout ? err.stdout.toString().trim() : '';
    const errorMsg = stderr || stdout || `命令以非零退出码 ${err.status || 'unknown'} 结束`;
    return { output: stdout || null, error: errorMsg, exitCode: err.status || 1 };
  }
}

// ─── 回滚 ────────────────────────────────────────────────────────────────────

/**
 * 执行回滚命令。
 * @param {string} rollbackCommand
 * @returns {{ output: string|null, error: string|null }}
 */
function executeRollback(rollbackCommand) {
  if (!rollbackCommand || rollbackCommand === '无') {
    return { output: null, error: null };
  }
  return executeCommand(rollbackCommand, false);
}

// ─── 步骤结果构造 ────────────────────────────────────────────────────────────

function buildStepResult(step, cmdResult, stepOk) {
  return {
    order:         step.order,
    step_type:     step.step_type,
    name:          step.name,
    ok:            stepOk,
    detail:        stepOk ? '成功' : (cmdResult.error || '执行失败'),
    command:       step.command,
    output:        cmdResult.output,
    error:         cmdResult.error,
  };
}

// ─── run ─────────────────────────────────────────────────────────────────────

/**
 * 按四步顺序执行工具安装流程。
 *
 * @param {string}  toolId
 * @param {{ dryRun?: boolean }} [options]
 * @returns {InstallResult}
 */
function run(toolId, options = {}) {
  const dryRun = options.dryRun === true;

  let config;
  try {
    config = loadPlugin(toolId);
  } catch (err) {
    return {
      tool_id:          toolId,
      tool_name:        toolId,
      success:          false,
      completed_at_step: 0,
      step_results:     [],
      rollback_executed: false,
      rollback_output:  null,
      error:            `加载插件失败：${err.message}`,
    };
  }

  const stepResults = [];
  let failedAtStep = null;
  let rollbackExecuted = false;
  let rollbackOutput = null;
  let finalError = null;

  const modeLabel = dryRun ? '[dryRun]' : '[run]';
  console.error(`${modeLabel} 开始执行工具：${config.name}（${toolId}）${dryRun ? '（仅打印，不执行）' : ''}`);

  for (const step of config.steps) {
    console.error(`${modeLabel}  步骤 ${step.order}/${4} [${step.step_type}] ${step.name}`);

    const cmdResult = executeCommand(step.command, dryRun);
    console.error(`${modeLabel}    命令：${step.command}`);
    if (cmdResult.output) {
      console.error(`${modeLabel}    输出：${cmdResult.output}`);
    }
    if (cmdResult.error) {
      console.error(`${modeLabel}    错误：${cmdResult.error}`);
    }

    // dryRun 模式：每步都视为成功（不真正执行）
    // 但 test-demo 的 verify 用 false 命令，在 dryRun 下会输出 [dryRun] 且 exitCode=0
    // 为了演示 dryRun 分支能展示所有命令，dryRun 模式下视为每步都成功
    let stepOk;
    if (dryRun) {
      stepOk = true; // dryRun 不执行，全部视为成功
    } else {
      // 真实模式：检查命令退出码 + 输出是否包含 expected_output
      const exitOk = cmdResult.exitCode === 0;
      const outputText = (cmdResult.output || '').trim();
      const outputMatch = !step.expected_output ||
        step.expected_output === '待核实' ||
        outputText.includes(step.expected_output);
      stepOk = exitOk && outputMatch;
    }

    const stepResult = buildStepResult(step, cmdResult, stepOk);
    stepResults.push(stepResult);

    if (!stepOk) {
      failedAtStep = step.order;
      finalError = `步骤 ${step.order} [${step.step_type}] ${step.name} 失败：${cmdResult.error || '输出不匹配'}`;
      console.error(`${modeLabel}    ✗ 失败，停止执行`);

      // 执行回滚
      const rb = executeRollback(config.rollback_command);
      rollbackExecuted = true;
      rollbackOutput = rb.output;
      if (rb.error) {
        console.error(`${modeLabel}    回滚命令也出错：${rb.error}`);
      }
      break;
    }

    console.error(`${modeLabel}    ✓ 成功`);
  }

  // 组装 InstallResult
  const result = {
    tool_id:           config.tool_id,
    tool_name:         config.name,
    success:           failedAtStep === null,
    completed_at_step: failedAtStep ? failedAtStep : 4,
    step_results:      stepResults,
    rollback_executed: rollbackExecuted,
    rollback_output:   rollbackOutput,
    error:             finalError || '无',
  };

  console.error(`${modeLabel} 完成：${config.name} — ${result.success ? '全部成功' : `在第 ${failedAtStep} 步失败`}`);
  return result;
}

// ─── 模块导出 ────────────────────────────────────────────────────────────────

module.exports = { loadPlugin, run };
