/**
 * AI 工具安装智能体 — 验收清单生成器（纯函数，Node / 浏览器通用）
 *
 * 入口：
 *   buildChecklist(opts) → string
 *
 * opts:
 *   tool_id        string   工具 ID
 *   tool_name      string   工具显示名称
 *   install_result object   InstallResult（模板引擎输出）
 *   detection_data  object  检测数据（可选，用于检测步骤的说明）
 */

const TOOL_NAME_MAP = {
  'claude-code': 'Claude Code',
  'n8n':         'n8n',
  'cursor':      'Cursor',
};

const STEP_LABELS = {
  detect:    '环境检测',
  install:   '安装',
  configure: '配置',
  verify:    '验证',
};

const STEP_ICONS = {
  detect:    '🔍',
  install:   '📦',
  configure: '⚙️',
  verify:    '✅',
};

/**
 * 构建验收清单 Markdown
 * @param {object} opts
 * @returns {string}
 */
function buildChecklist(opts) {
  const {
    tool_id         = '',
    tool_name       = '',
    install_result  = null,
    detection_data  = null,
  } = opts;

  if (!install_result || !install_result.step_results) {
    return '# 验收清单\n\n⚠️ 缺少安装结果数据，无法生成清单。\n';
  }

  const displayToolName = tool_name || TOOL_NAME_MAP[tool_id] || tool_id;
  const stepResults = install_result.step_results;
  const overallOk = install_result.success;

  const lines = [];

  // ── 标题 ───────────────────────────────────────────────────────────────────
  lines.push(`# 验收清单 — ${escapeMd(displayToolName)}`);
  lines.push('');
  lines.push('> **使用方法**：请在每项确认后打勾（☑️）。');
  lines.push('');

  // ── 基本信息 ───────────────────────────────────────────────────────────────
  lines.push('| 项目 | 内容 |');
  lines.push('|------|------|');
  lines.push(`| 工具名称 | ${escapeMd(displayToolName)}（${escapeMd(tool_id)}）|`);
  lines.push(`| 整体状态 | ${overallOk ? '✅ 安装成功' : '❌ 安装失败'} |`);
  const passedSteps = stepResults.filter(s => s.ok).length;
  lines.push(`| 完成步骤 | ${passedSteps} / 4（流程推进到第 ${install_result.completed_at_step} 步） |`);
  lines.push('');

  // ── 逐项清单 ───────────────────────────────────────────────────────────────
  lines.push('---');
  lines.push('');
  lines.push('## 逐项验收');
  lines.push('');

  const stepOrder = ['detect', 'install', 'configure', 'verify'];
  for (const targetType of stepOrder) {
    const sr = stepResults.find(s => s.step_type === targetType);
    if (!sr) continue;

    const icon = STEP_ICONS[sr.step_type] || '•';
    const label = STEP_LABELS[sr.step_type] || sr.step_type;
    const statusSymbol = sr.ok ? '☑️' : '☐';
    const statusHint = sr.ok ? '**通过**' : '**未通过**';
    const stepName = sr.name || label;

    lines.push(`### ${icon} ${label} — ${escapeMd(stepName)}`);
    lines.push('');
    lines.push(`- **验收状态**：${statusHint}（操作员判定）`);
    lines.push(`- **执行命令**：\`${escapeMd(sr.command || '—')}\``);
    if (sr.output) {
      lines.push(`- **输出摘要**：${escapeMd(sr.output.slice(0, 200))}`);
    }
    if (sr.error) {
      lines.push(`- **错误信息**：${escapeMd(sr.error.slice(0, 200))}`);
    }
    lines.push('');
    lines.push(`> 客户确认：${statusSymbol} 已确认${sr.ok ? '' : ' — 请与安装工程师确认修复方案'}`);
    lines.push('');
  }

  // ── 失败步骤说明 ────────────────────────────────────────────────────────────
  if (!overallOk) {
    lines.push('---');
    lines.push('');
    lines.push('## 未通过说明');
    lines.push('');
    lines.push(`> ⚠️ 安装流程在第 ${install_result.completed_at_step} 步停止，以下步骤未执行。`);
    lines.push('');
    lines.push(`**失败原因**：${escapeMd(install_result.error || '未知')}`);
    lines.push('');
    if (install_result.rollback_executed) {
      lines.push('> 回滚命令已执行，系统已恢复到安装前状态。');
    } else {
      lines.push('> 回滚命令未执行，如需回滚请手动执行相关卸载命令。');
    }
    lines.push('');
  }

  // ── 客户签字区 ──────────────────────────────────────────────────────────────
  lines.push('---');
  lines.push('');
  lines.push('## 客户确认');
  lines.push('');
  lines.push('| 确认项 | 客户签字/打勾 | 日期 |');
  lines.push('|--------|--------------|------|');
  lines.push(`| 所有验收项均已确认 | | |`);
  lines.push(`| 7 天兜底说明已知晓 | | |`);
  lines.push('| 服务完成，双方确认 | | |');
  lines.push('');
  lines.push('**安装工程师**：_________________  **客户**：_________________');
  lines.push('');
  lines.push('**日期**：_________________');
  lines.push('');

  return lines.join('\n');
}

/**
 * Markdown 文本转义（纯文本，防止 MD 表格/代码块注入）。
 */
function escapeMd(text) {
  if (text == null) return '';
  return String(text)
    .replace(/\\/g, '\\\\')
    .replace(/\|/g, '\\|')
    .replace(/\n/g, ' ');
}

// ─── ESM 兼容导出 ─────────────────────────────────────────────────────────────

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { buildChecklist };
}

if (typeof window !== 'undefined') {
  window.buildChecklist = buildChecklist;
}
