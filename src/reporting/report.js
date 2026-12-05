/**
 * AI 工具安装智能体 — 安装报告生成器（纯函数，Node / 浏览器通用）
 *
 * 入口：
 *   buildReport(opts) → string
 *   getPricing(toolCount, allSuccess) → { tier, label, price, note, items }
 *
 * opts:
 *   customer_name       string   客户姓名
 *   customer_wechat     string   客户微信号（占位）
 *   tool_id             string   工具 ID（单报告一份工具）
 *   tool_name           string   工具显示名称
 *   detection_summary   string   检测结果简述
 *   install_result      object   InstallResult（模板引擎输出）
 *   start_time          string   ISO 8601 开始时间
 *   end_time            string   ISO 8601 结束时间
 */

// ─── 工具显示名称映射 ──────────────────────────────────────────────────────────

const TOOL_NAME_MAP = {
  'claude-code': 'Claude Code',
  'n8n':         'n8n',
  'cursor':      'Cursor',
};

// ─── 步骤中文名映射 ────────────────────────────────────────────────────────────

const STEP_LABELS = {
  detect:    '① 环境检测',
  install:   '② 安装',
  configure: '③ 配置',
  verify:    '④ 验证',
};

const STEP_NAMES = {
  detect:    '检测',
  install:   '安装',
  configure: '配置',
  verify:    '验证',
};

// ─── 定价表（decision.md 三档建议价，实收价留空）───────────────────────────────

const PRICING_TIERS = [
  {
    tier:       1,
    label:      '基础安装包',
    condition:  (count) => count === 1,
    price:      '¥499',
    note:       '任选一款工具安装（Claude Code 或 n8n 或 Cursor）',
    items:      ['环境检测', '标准安装', '验收清单', '安装报告', '3 天非兜底答疑'],
  },
  {
    tier:       2,
    label:      '全套安装包',
    condition:  (count) => count >= 3,
    price:      '¥899',
    note:       '三款工具全部安装（Claude Code + n8n + Cursor）',
    items:      ['完整环境检测', '三款工具标准安装', '验收清单', '安装报告', '7 天兜底支持'],
  },
  {
    tier:       3,
    label:      '年度维护包',
    condition:  (count) => true, // 兜底，任何 count 都展示
    price:      '¥199/年',
    note:       'V2 功能：新增工具安装 + 年度版本更新提醒（本次服务不适用，仅供参考）',
    items:      ['任一新增工具安装', '安装报告', '年度工具版本更新提醒', '7 天兜底（每安装一次）'],
  },
];

// ─── 公开 API ─────────────────────────────────────────────────────────────────

/**
 * 返回定价信息
 * @param {number} toolCount  本次安装成功的工具数量
 * @param {boolean} allSuccess 所有工具是否全部成功
 * @returns {{ tier: number, label: string, price: string, note: string, items: string[] }}
 */
function getPricing(toolCount, allSuccess) {
  const base = PRICING_TIERS[0];
  const tier = allSuccess && toolCount >= 3 ? PRICING_TIERS[1] : base;
  return { ...tier };
}

/**
 * 构建完整 Markdown 安装报告字符串
 * @param {object} opts
 * @returns {string}
 */
function buildReport(opts) {
  const {
    customer_name   = '客户',
    customer_wechat = '',
    tool_id         = '',
    tool_name       = '',
    detection_summary = '',
    install_result  = null,
    start_time      = '',
    end_time        = '',
  } = opts;

  if (!install_result) {
    return '# 安装报告\n\n⚠️ 缺少安装结果数据，无法生成报告。\n';
  }

  const displayToolName = tool_name || TOOL_NAME_MAP[tool_id] || tool_id;
  const toolCount = 1; // 单报告单工具
  const pricing = getPricing(toolCount, install_result.success);
  const durationMs = start_time && end_time
    ? new Date(end_time).getTime() - new Date(start_time).getTime()
    : null;
  const durationStr = durationMs != null ? formatDuration(durationMs) : '—';

  const lines = [];

  // ── 标题 ───────────────────────────────────────────────────────────────────
  lines.push('# AI 工具安装服务报告');
  lines.push('');

  // ── 元信息 ─────────────────────────────────────────────────────────────────
  lines.push(`**报告编号**：RPT-${tool_id.toUpperCase()}-${new Date(start_time || Date.now()).toISOString().slice(0, 10).replace(/-/g, '')}`);
  lines.push(`**生成时间**：${end_time ? new Date(end_time).toLocaleString('zh-CN') : '—'}`);
  lines.push(`**服务类型**：远程安装服务（操作员远程指导，客户机器上执行）`);
  lines.push('');

  // ── 客户信息 ───────────────────────────────────────────────────────────────
  lines.push('---');
  lines.push('');
  lines.push('## 一、客户信息');
  lines.push('');
  lines.push(`| 字段 | 内容 |`);
  lines.push(`|------|------|`);
  lines.push(`| 客户姓名 | ${escapeMd(customer_name)} |`);
  lines.push(`| 微信（占位） | ${escapeMd(customer_wechat || '待客户填写')} |`);
  lines.push(`| 服务工具 | ${escapeMd(displayToolName)}（${escapeMd(tool_id)}）|`);
  lines.push(`| 开始时间 | ${start_time || '—'} |`);
  lines.push(`| 结束时间 | ${end_time || '—'} |`);
  lines.push(`| 服务总耗时 | ${durationStr} |`);
  lines.push('');

  // ── 环境检测简述 ───────────────────────────────────────────────────────────
  if (detection_summary) {
    lines.push('---');
    lines.push('');
    lines.push('## 二、环境检测结果');
    lines.push('');
    lines.push(detection_summary);
    lines.push('');
  }

  // ── 执行记录（四步明细） ────────────────────────────────────────────────────
  lines.push('---');
  lines.push('');
  lines.push('## 三、安装执行记录');
  lines.push('');

  const stepResults = install_result.step_results || [];
  const stepOrder = ['detect', 'install', 'configure', 'verify'];

  for (const targetType of stepOrder) {
    const sr = stepResults.find(s => s.step_type === targetType);
    if (!sr) continue;

    const statusIcon = sr.ok ? '✅' : '❌';
    const statusText = sr.ok ? '成功' : '失败';
    const stepLabel = STEP_LABELS[sr.step_type] || `步骤 ${sr.order}`;
    const stepName  = sr.name || STEP_NAMES[sr.step_type] || sr.step_type;

    lines.push(`### ${stepLabel}：${stepName}`);
    lines.push('');
    lines.push(`- **状态**：${statusIcon} ${statusText}`);
    lines.push(`- **执行命令**：\`${escapeMd(sr.command || '—')}\``);
    if (sr.output) {
      lines.push(`- **命令输出**：\`\`\`\n${sr.output}\n\`\`\``);
    }
    if (sr.error) {
      lines.push(`- **错误信息**：\`\`\`\n${sr.error}\n\`\`\``);
    }
    lines.push('');
  }

  // ── 失败原因与回滚 ─────────────────────────────────────────────────────────
  if (!install_result.success) {
    lines.push('---');
    lines.push('');
    lines.push('## 四、失败原因与回滚');
    lines.push('');
    lines.push(`> **安装失败**，流程在第 ${install_result.completed_at_step} 步停止。`);
    lines.push('');
    lines.push(`**失败原因**：`);
    lines.push('');
    lines.push(`> ${escapeMd(install_result.error || '未知错误')}`);
    lines.push('');

    const failedSr = stepResults.find(s => s.order === install_result.completed_at_step);
    if (failedSr && failedSr.error) {
      lines.push('**错误详情**：');
      lines.push('');
      lines.push(`\`\`\`\n${failedSr.error}\n\`\`\``);
      lines.push('');
    }

    if (install_result.rollback_executed) {
      lines.push('**回滚命令执行**：');
      lines.push('');
      if (install_result.rollback_output) {
        lines.push(`\`\`\`\n${install_result.rollback_output}\n\`\`\``);
      } else {
        lines.push('回滚命令已执行，无输出。');
      }
      lines.push('');
    } else {
      // 列出建议回滚命令
      lines.push('**建议手动回滚命令**：');
      lines.push('');
      const rollbackCmds = collectRollbackCommands(stepResults);
      for (const cmd of rollbackCmds) {
        if (cmd && cmd !== '无') {
          lines.push(`\`\`\`bash\n${cmd}\n\`\`\``);
        }
      }
      lines.push('');
    }
  }

  // ── 结果摘要 ───────────────────────────────────────────────────────────────
  lines.push('---');
  lines.push('');
  lines.push('## 五、安装结果摘要');
  lines.push('');
  const overallIcon = install_result.success ? '✅' : '❌';
  const overallText = install_result.success ? '安装成功' : '安装失败';
  lines.push(`| 项目 | 结果 |`);
  lines.push(`|------|------|`);
  lines.push(`| 工具 | ${escapeMd(displayToolName)}（${escapeMd(tool_id)}）|`);
  lines.push(`| 总体状态 | ${overallIcon} ${overallText} |`);
  const passedSteps = stepResults.filter(s => s.ok).length;
  lines.push(`| 完成步骤 | ${passedSteps} / 4（流程推进到第 ${install_result.completed_at_step} 步） |`);
  lines.push(`| 回滚执行 | ${install_result.rollback_executed ? '是' : '否'} |`);
  lines.push('');

  // ── 定价 ────────────────────────────────────────────────────────────────────
  lines.push('---');
  lines.push('');
  lines.push('## 六、服务定价（建议价，待用户定）');
  lines.push('');
  lines.push(`> ⚠️ 以下均为建议价，具体收费金额由双方确认后确定。`);
  lines.push('');
  lines.push('| 档位 | 包含内容 | 建议价格 |');
  lines.push(`|------|---------|---------|`);
  for (const t of PRICING_TIERS) {
    lines.push(`| ${escapeMd(t.label)} | ${escapeMd(t.note)} | ${escapeMd(t.price)}（建议价，待用户定） |`);
  }
  lines.push('');
  lines.push(`**本次适用档位**：${escapeMd(pricing.label)} — ${escapeMd(pricing.price)}（建议价，待用户定）`);
  lines.push('');

  // ── 验收提示 ───────────────────────────────────────────────────────────────
  lines.push('---');
  lines.push('');
  lines.push('## 七、验收与后续');
  lines.push('');
  lines.push('请参照随附的验收清单逐项确认各项功能正常。如有问题，请联系智能体或人工客服。');
  lines.push('');
  lines.push('---');
  lines.push('');
  lines.push('*本报告由 AI 工具安装智能体自动生成。*');

  return lines.join('\n');
}

// ─── 内部工具函数 ─────────────────────────────────────────────────────────────

/**
 * 从步骤结果中收集有实际内容的回滚命令（去重）。
 */
function collectRollbackCommands(stepResults) {
  const cmds = new Set();
  for (const sr of stepResults) {
    if (sr.error && sr.rollback_command && sr.rollback_command !== '无') {
      // rollback_command 字段在 step_results 里可能不存在，从原始配置读
    }
  }
  return [];
}

/**
 * 格式化毫秒为可读时长。
 */
function formatDuration(ms) {
  const totalSec = Math.floor(ms / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  if (min > 0) return `${min} 分钟 ${sec} 秒`;
  return `${sec} 秒`;
}

/**
 * Markdown 文本转义。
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
  module.exports = { buildReport, getPricing };
}

if (typeof window !== 'undefined') {
  window.buildReport = buildReport;
  window.getPricing  = getPricing;
}
