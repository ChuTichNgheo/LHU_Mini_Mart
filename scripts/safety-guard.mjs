#!/usr/bin/env node
/**
 * safety-guard.mjs — Antigravity PreToolUse Hook bảo vệ lệnh shell (run_command).
 *
 * Nguyên tắc:
 *   - KHÔNG chặn đọc file .env (để AI hỗ trợ chủ sàn cấu hình & lấy key).
 *   - CHẶN CỨNG (deny) thao tác git add/commit dính file .env thật (không phải .env.example).
 *   - HỎI XÁC NHẬN (force_ask) trước lệnh xóa dữ liệu / phá hủy không hoàn tác.
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");

function readStdinSafe(timeoutMs = 300) {
  if (process.stdin.isTTY) return Promise.resolve("");
  return new Promise((resolve) => {
    let data = "";
    const timer = setTimeout(() => resolve(data), timeoutMs);
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => {
      data += chunk;
    });
    process.stdin.on("end", () => {
      clearTimeout(timer);
      resolve(data);
    });
    process.stdin.on("error", () => {
      clearTimeout(timer);
      resolve(data);
    });
  });
}

function isRealEnvPath(filePath) {
  const base = path.basename(filePath.trim().replace(/^["']|["']$/g, ""));
  if (base.endsWith(".example") || base.endsWith(".sample") || base.endsWith(".template")) {
    return false;
  }
  return base === ".env" || base.startsWith(".env.");
}

function getStagedEnvFiles() {
  if (!fs.existsSync(path.join(ROOT, ".git"))) return [];
  try {
    return execFileSync("git", ["diff", "--cached", "--name-only"], {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    })
      .split(/\r?\n/)
      .filter((f) => f && isRealEnvPath(f));
  } catch {
    return [];
  }
}

function evaluateCommand(cmd) {
  const normalized = cmd.trim();
  if (!normalized) return { decision: "allow" };

  // 1. Chặn cứng git add file .env thật
  if (/\bgit\s+add\b/i.test(normalized)) {
    const envTokenRegex = /(?:^|[\s"'=\\\/])(\.env(?:\.[a-z0-9_-]+)?)(?=$|[\s"';&|])/gi;
    let m;
    while ((m = envTokenRegex.exec(normalized)) !== null) {
      if (isRealEnvPath(m[1])) {
        return {
          decision: "deny",
          reason: `Bị chặn bởi safety-guard: KHÔNG được git add file môi trường thật "${m[1]}". Chỉ được commit file .env.example.`,
        };
      }
    }
  }

  // 2. Chặn cứng git commit nếu trong staging đang lỡ có file .env thật
  if (/\bgit\s+commit\b/i.test(normalized)) {
    const stagedEnv = getStagedEnvFiles();
    if (stagedEnv.length > 0) {
      return {
        decision: "deny",
        reason: `Bị chặn bởi safety-guard: Phát hiện file .env thật đang staged (${stagedEnv.join(", ")}). Hãy unstage trước khi commit.`,
      };
    }
  }

  // 3. Hỏi xác nhận bắt buộc trước các lệnh phá hủy dữ liệu không hoàn tác
  const destructiveRules = [
    {
      re: /\bdocker(?:\s+compose|-compose)\b[^\n]*\bdown\b[^\n]*(?:--volumes|\s-[a-z]*v\b)/i,
      label: "xóa toàn bộ volume dữ liệu Docker (PostgreSQL/uploads)",
    },
    {
      re: /\bgit\s+reset\s+--hard\b/i,
      label: "git reset --hard (xóa toàn bộ thay đổi chưa commit)",
    },
    {
      re: /\bgit\s+push\b[^\n]*(?:--force\b|--force-with-lease\b|\s-f\b)/i,
      label: "git push --force (ghi đè lịch sử Git trên remote)",
    },
    {
      re: /\bgit\s+clean\b[^\n]*-[a-z]*f/i,
      label: "git clean -f (xóa vĩnh viễn các file chưa track)",
    },
    {
      re: /\b(?:DROP\s+(?:DATABASE|SCHEMA|TABLE)|TRUNCATE\s+TABLE)\b/i,
      label: "xóa/làm rỗng bảng hoặc cơ sở dữ liệu SQL",
    },
  ];

  for (const rule of destructiveRules) {
    if (rule.re.test(normalized)) {
      return {
        decision: "force_ask",
        reason: `Lệnh có nguy cơ ${rule.label}. Vui lòng kiểm tra kỹ và xác nhận trước khi chạy.`,
      };
    }
  }

  return { decision: "allow" };
}

async function main() {
  const raw = await readStdinSafe(300);
  if (!raw.trim()) {
    process.stdout.write(JSON.stringify({ decision: "allow" }));
    return;
  }

  let cmd = "";
  try {
    const payload = JSON.parse(raw);
    cmd =
      payload?.toolCall?.args?.CommandLine ||
      payload?.toolCall?.args?.command ||
      "";
  } catch {
    process.stdout.write(JSON.stringify({ decision: "allow" }));
    return;
  }

  const result = evaluateCommand(String(cmd));
  process.stdout.write(JSON.stringify(result));
}

main().catch(() => {
  process.stdout.write(JSON.stringify({ decision: "allow" }));
});
