#!/usr/bin/env node
// ---------------------------------------------------------------------------
// AI 工具安装智能体 — 报告/清单生成 CLI 演示脚本
//
// 用法：
//   node src/reporting/report-cli.js [tool_id]
//
// 示例（读取 test-demo 结果生成样本报告）：
//   node src/reporting/report-cli.js test-demo
//
// 输出：
//   ../docs/report-sample.md   — 安装报告样本
//   ../docs/checklist-sample.md — 验收清单样本
// ---------------------------------------------------------------------------

const fs   = require('fs');
const path = require('path');

// ─── 路径解析（report-cli.js 在 src/reporting/ 下）────────────────────────────

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const PLUGIN_DIR = path.join(REPO_ROOT, 'src', 'plugins');
const DOCS_DIR   = path.join(REPO_ROOT, 'docs');

// ─── 动态加载模块（兼容 CJS 和 ESM）─────────────────────────────────────────

function loadModule(modulePath) {
  const resolved = require.resolve(modulePath);
  delete require.cache[resolved];
  return require(resolved);
}

// ─── 主逻辑 ───────────────────────────────────────────────────────────────────

function main() {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    console.error('用法：node src/reporting/report-cli.js <tool_id>');
    console.error('示例：node src/reporting/report-cli.js test-demo');
    process.exit(1);
  }

  const toolId = args[0];

  // 1. 加载报告生成器
  const reportingDir = path.join(REPO_ROOT, 'src', 'reporting');
  const { buildReport }  = loadModule(path.join(reportingDir, 'report.js'));
  const { buildChecklist } = loadModule(path.join(reportingDir, 'checklist.js'));

  // 2. 读取引擎测试输出，提取各测试的 JSON 结果（或手动构造）
  const testOutputPath = path.join(DOCS_DIR, 'engine-test-output.txt');
  let installResult;
  try {
    const raw = fs.readFileSync(testOutputPath, 'utf8');

    // 方案 A：尝试从文件中直接解析 JSON 块
    const blocks = raw.split(/={10,}\s*TEST\s+\d+\s+RESULT\s*={10,}/);
    installResult = null;

    for (const block of blocks) {
      const firstBrace  = block.indexOf('{');
      const lastBrace   = block.lastIndexOf('}');
      if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) continue;

      const jsonStr = block.slice(firstBrace, lastBrace + 1);
      try {
        const candidate = JSON.parse(jsonStr);
        if (candidate && candidate.tool_id && Array.isArray(candidate.step_results)) {
          installResult = candidate;
          break;
        }
      } catch (_) {
        // continue
      }
    }

    // 方案 B：手动从引擎测试日志构造 test-demo 的 InstallResult
    if (!installResult) {
      // engine-test-output.txt 里的 test-demo 日志：
      //   步骤 1-3 echo 成功，步骤 4 false 失败，触发回滚（rollback_command = "无"）
      installResult = {
        tool_id:           'test-demo',
        tool_name:         'Test Demo',
        success:           false,
        completed_at_step: 4,
        step_results: [
          {
            order:     1,
            step_type: 'detect',
            name:      '检测',
            ok:        true,
            detail:    '成功',
            command:   "echo 'detect-ok'",
            output:    'detect-ok',
            error:     null,
          },
          {
            order:     2,
            step_type: 'install',
            name:      '安装',
            ok:        true,
            detail:    '成功',
            command:   "echo 'install-ok'",
            output:    'install-ok',
            error:     null,
          },
          {
            order:     3,
            step_type: 'configure',
            name:      '配置',
            ok:        true,
            detail:    '成功',
            command:   "echo 'configure-ok'",
            output:    'configure-ok',
            error:     null,
          },
          {
            order:     4,
            step_type: 'verify',
            name:      '验证（故意失败）',
            ok:        false,
            detail:    '命令以非零退出码 1 结束',
            command:   'false',
            output:    null,
            error:     '命令以非零退出码 1 结束',
          },
        ],
        rollback_executed: true,
        rollback_output:   null,
        error:             '步骤 4 [verify] 验证（故意失败） 失败：命令以非零退出码 1 结束',
      };
      console.error('[report-cli] 引擎输出文件无 JSON 块，使用手动构造的 test-demo 结果生成样本。');
    }
  } catch (err) {
    console.error(`读取测试输出失败：${err.message}`);
    process.exit(1);
  }

  // 3. 构造报告输入数据
  const now = new Date();
  const startTime = new Date(now.getTime() - 90 * 60 * 1000).toISOString(); // 90 分钟前
  const endTime   = now.toISOString();

  const customer = {
    name:    '张三',
    wechat:  'zhangsan_wx_placeholder',
  };

  const reportOpts = {
    customer_name:      customer.name,
    customer_wechat:    customer.wechat,
    tool_id:            installResult.tool_id,
    tool_name:          installResult.tool_name,
    detection_summary:  `\`node --version\` 输出：v20.10.0\n\`npm --version\` 输出：9.8.1\nNode.js 和 npm 均满足安装要求。`,
    install_result:     installResult,
    start_time:         startTime,
    end_time:           endTime,
  };

  // 4. 生成报告
  const reportMd = buildReport(reportOpts);
  console.log(reportMd);

  // 5. 生成验收清单
  const checklistMd = buildChecklist({
    tool_id:       installResult.tool_id,
    tool_name:     installResult.tool_name,
    install_result: installResult,
  });

  // 6. 写入样本文件
  const reportSamplePath    = path.join(DOCS_DIR, 'report-sample.md');
  const checklistSamplePath = path.join(DOCS_DIR, 'checklist-sample.md');

  fs.writeFileSync(reportSamplePath,    reportMd,    'utf8');
  fs.writeFileSync(checklistSamplePath, checklistMd, 'utf8');

  console.error('\n────────────────────────────────────────────');
  console.error(`✅ 样本报告已写入：${reportSamplePath}`);
  console.error(`✅ 样本清单已写入：${checklistSamplePath}`);
}

main();
