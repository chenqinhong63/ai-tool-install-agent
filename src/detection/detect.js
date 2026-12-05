#!/usr/bin/env node
// ---------------------------------------------------------------------------
// AI 工具安装智能体 — 环境检测模块
//
// 检测项：
//   1. OS 类型及版本
//   2. Node.js 是否已安装及版本号
//   3. Docker 是否已安装且 daemon 可正常运行
//   4. 磁盘剩余空间（GB）
//   5. 网络能否连通 npm 官方源（registry.npmjs.org:443）
//      和 Docker Hub（registry-1.docker.io:443）
//
// 无外部 npm 依赖，仅使用 Node.js 内置模块。
// 输出：结构化 JSON 报告到 stdout，每项含 ok / detail / value。
// ---------------------------------------------------------------------------

const { execSync } = require('child_process');
const net = require('net');
const os = require('os');
const fs = require('fs');
const path = require('path');

// ─── 工具函数 ────────────────────────────────────────────────────────────────

function shell(command) {
  try {
    return execSync(command, { encoding: 'utf8', timeout: 15_000 }).trim();
  } catch {
    return null;
  }
}

function checkTcpPort(host, port, timeoutMs = 8000) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    const timer = setTimeout(() => {
      socket.destroy();
      resolve(false);
    }, timeoutMs);

    socket.connect(port, host, () => {
      clearTimeout(timer);
      socket.end();
      resolve(true);
    });

    socket.on('error', () => {
      clearTimeout(timer);
      socket.destroy();
      resolve(false);
    });
  });
}

function parseDfAvailable(line) {
  const parts = line.split(/\s+/);
  const availBlocks = parseInt(parts[3], 10);
  if (isNaN(availBlocks)) return null;
  return Math.round((availBlocks / 1024 / 1024) * 100) / 100;
}

function parseNodeVersion(verStr) {
  const m = verStr.match(/v?(\d+\.\d+\.\d+)/);
  return m ? m[1] : null;
}

// ─── 五项检测 ────────────────────────────────────────────────────────────────

function detectOS() {
  const platform = os.platform();
  const release  = os.release();
  const arch     = os.arch();
  const hostname = os.hostname();

  const nameMap = {
    linux: 'Linux', darwin: 'macOS', win32: 'Windows',
  };
  const archMap = {
    x64: 'x86-64', arm64: 'arm64', ia32: 'x86 (32-bit)', arm: 'arm',
  };

  const displayName = nameMap[platform] || platform;
  const displayArch = archMap[arch] || arch;

  return {
    ok:     true,
    detail: `${displayName} ${release}（${displayArch}），主机名 ${hostname}`,
    value:  { platform, release, arch: displayArch, hostname },
  };
}

function detectNode() {
  const raw = shell('node --version');
  if (!raw) {
    return { ok: false, detail: 'node 命令未找到，Node.js 未安装', value: null };
  }
  const version = parseNodeVersion(raw);
  if (!version) {
    return { ok: false, detail: `node --version 输出异常：${raw}`, value: raw };
  }
  return {
    ok:     true,
    detail: `Node.js 已安装，版本 ${version}`,
    value:  { raw_output: raw, version },
  };
}

function detectDocker() {
  const verRaw = shell('docker --version');
  if (!verRaw) {
    return { ok: false, detail: 'docker 命令未找到，Docker 未安装或不在 PATH 中', value: null };
  }
  const infoRaw = shell('docker info 2>&1');
  if (infoRaw === null) {
    return {
      ok:     false,
      detail: `Docker CLI 已安装（${verRaw}），但 daemon 无法连接，请确认 Docker 已启动`,
      value:  { raw_output: verRaw, daemon_reachable: false },
    };
  }
  return {
    ok:     true,
    detail: `Docker 已安装且 daemon 正常运行（${verRaw}）`,
    value:  { raw_output: verRaw, daemon_reachable: true },
  };
}

function detectDisk() {
  let dfOutput = shell('df -P .');
  let freeGB = null;

  if (dfOutput !== null) {
    const lines = dfOutput.split('\n');
    if (lines.length >= 2) {
      const parts = lines[1].split(/\s+/);
      const availBlocks = parseInt(parts[3], 10);
      if (!isNaN(availBlocks)) {
        freeGB = Math.round((availBlocks / 1024 / 1024) * 100) / 100;
      }
    }
  }

  if (freeGB === null) {
    try {
      const stats = fs.statfsSync(process.cwd());
      freeGB = Math.round((stats.bsize * stats.bavail / 1024 / 1024 / 1024) * 100) / 100;
    } catch {
      return { ok: false, detail: '无法读取磁盘剩余空间', value: null };
    }
  }

  const sufficient = freeGB >= 5;
  return {
    ok:     true,
    detail: sufficient
      ? `磁盘剩余空间充足：${freeGB} GB（≥ 5 GB 阈值）`
      : `磁盘剩余空间告警：${freeGB} GB，低于 5 GB 阈值，可能影响安装`,
    value:  { free_gb: freeGB, threshold_gb: 5, sufficient },
  };
}

async function detectNetwork() {
  const targets = [
    { name: 'npm 官方源',  host: 'registry.npmjs.org',   port: 443 },
    { name: 'Docker Hub',  host: 'registry-1.docker.io', port: 443 },
  ];

  const results = [];
  for (const t of targets) {
    const reachable = await checkTcpPort(t.host, t.port);
    results.push({
      target:    t.name,
      host:      t.host,
      port:      t.port,
      reachable,
      detail: reachable
        ? `${t.name}（${t.host}:${t.port}）网络可达`
        : `无法连接 ${t.name}（${t.host}:${t.port}），请检查网络或代理设置`,
    });
  }

  const allOk = results.every((r) => r.reachable);
  return {
    ok:     allOk,
    detail: results.map((r) => r.detail).join('；'),
    value:  results,
  };
}

// ─── 主流程 ──────────────────────────────────────────────────────────────────

async function main() {
  const checks = [
    { key: 'os',      label: '操作系统及版本' },
    { key: 'node',    label: 'Node.js 环境' },
    { key: 'docker',  label: 'Docker 环境' },
    { key: 'disk',    label: '磁盘剩余空间' },
    { key: 'network', label: '网络连通性' },
  ];

  const report = {
    timestamp:  new Date().toISOString(),
    hostname:   os.hostname(),
    checks:     {},
    overall_ok: null,
  };

  for (const { key, label } of checks) {
    process.stderr.write(`[detect] 正在检测：${label}…\n`);

    let result;
    if (key === 'disk') {
      result = detectDisk();
    } else if (key === 'network') {
      result = await detectNetwork();
    } else {
      const fn = { os: detectOS, node: detectNode, docker: detectDocker }[key];
      result = fn();
    }

    report.checks[key] = result;
  }

  report.overall_ok = Object.values(report.checks).every((c) => c.ok);

  const output = JSON.stringify(report, null, 2);

  const outFile = path.join(__dirname, '..', '..', 'docs', 'detection-report.json');
  try {
    fs.writeFileSync(outFile, output, 'utf8');
    process.stderr.write(`[detect] 报告已写入：${outFile}\n`);
  } catch (e) {
    process.stderr.write(`[detect] 写入文件失败：${e.message}\n`);
  }

  console.log(output);
  process.exit(report.overall_ok ? 0 : 1);
}

main();
