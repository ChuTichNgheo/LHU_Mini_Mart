#!/usr/bin/env node
/**
 * sync-context.mjs — Tự động đồng bộ bản đồ code thực tế vào docs/CONTEXT.md (ghi đè tại chỗ).
 *
 * Chế độ chạy:
 *   1. Thủ công:               node scripts/sync-context.mjs
 *   2. Antigravity PostToolUse: node scripts/sync-context.mjs --hook-post-tool
 *   3. Antigravity SessionStart: node scripts/sync-context.mjs --hook-session-start
 *
 * Không phụ thuộc thư viện ngoài (chỉ dùng Node.js built-in modules).
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");
const CONTEXT_PATH = path.join(ROOT, "docs", "CONTEXT.md");

const START_MARKER = "<!-- AUTO_SYNC:START -->";
const END_MARKER = "<!-- AUTO_SYNC:END -->";

const IGNORE_DIRS = new Set([
  ".git",
  "node_modules",
  ".next",
  "dist",
  "build",
  "out",
  ".turbo",
  ".vercel",
  "__pycache__",
  ".venv",
  "venv",
  "env",
  ".pytest_cache",
  ".mypy_cache",
  ".ruff_cache",
  "backups",
]);

const IGNORE_FILES = new Set([".gitkeep", ".DS_Store", "Thumbs.db"]);

const AREAS = [
  { key: "apps/customer", label: "`apps/customer`" },
  { key: "apps/management", label: "`apps/management`" },
  { key: "services/api", label: "`services/api`" },
  { key: "packages", label: "`packages/`" },
  { key: "scripts", label: "`scripts/`" },
  { key: "docs", label: "`docs/`" },
];

function toPosix(p) {
  return p.split(path.sep).join("/");
}

function collectFiles(dirPath, relBase = "") {
  const results = [];
  if (!fs.existsSync(dirPath)) return results;

  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (IGNORE_DIRS.has(entry.name)) continue;
      const nextRel = relBase ? `${relBase}/${entry.name}` : entry.name;
      results.push(...collectFiles(path.join(dirPath, entry.name), nextRel));
    } else if (entry.isFile()) {
      if (IGNORE_FILES.has(entry.name)) continue;
      const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
      results.push(rel);
    }
  }
  return results;
}

function summarizeArea(files) {
  if (files.length === 0) {
    return { status: "Khung rỗng", note: "Chưa có file thực thi" };
  }
  // Nhóm theo thư mục con cấp 1 để bảng luôn gọn dù dự án lớn lên hàng trăm file
  const groups = new Map();
  for (const f of files) {
    const parts = f.split("/");
    const bucket = parts.length > 1 ? parts.slice(0, Math.min(2, parts.length - 1)).join("/") : "(root)";
    groups.set(bucket, (groups.get(bucket) || 0) + 1);
  }
  const summaryParts = Array.from(groups.entries())
    .slice(0, 5)
    .map(([k, count]) => (k === "(root)" ? `${count} file gốc` : `\`${k}\` (${count})`));
  if (groups.size > 5) {
    summaryParts.push(`+${groups.size - 5} mục khác`);
  }
  return {
    status: "Đang hoạt động",
    note: summaryParts.join(", "),
  };
}

function buildAutoBlock() {
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 16).replace("T", " ") + " UTC";

  const rows = [];
  const highlights = [];

  for (const area of AREAS) {
    const absDir = path.join(ROOT, area.key);
    const files = collectFiles(absDir);
    const { status, note } = summarizeArea(files);
    rows.push(`| ${area.label} | \`${files.length}\` | ${status} | ${note} |`);

    // Liệt kê file thực thi ngắn gọn (chỉ tối đa 6 file đại diện cho các khu vực code)
    if (files.length > 0 && area.key !== "docs") {
      const sample = files.slice(0, 6).map((f) => `\`${area.key}/${f}\``).join(", ");
      const more = files.length > 6 ? ` *(+${files.length - 6} file khác)*` : "";
      highlights.push(`- **${area.key}:** ${sample}${more}`);
    }
  }

  const lines = [
    START_MARKER,
    `_Tự động đồng bộ lúc: \`${dateStr}\` bởi \`scripts/sync-context.mjs\`_`,
    "",
    "| Khu vực | Số file | Trạng thái | Phân bổ chính |",
    "| :--- | :---: | :--- | :--- |",
    ...rows,
  ];

  if (highlights.length > 0) {
    lines.push("", "**File code/script hiện có (tóm tắt gọn):**", ...highlights);
  }

  lines.push(END_MARKER);
  return lines.join("\n");
}

function syncContextFile() {
  if (!fs.existsSync(CONTEXT_PATH)) return false;
  const current = fs.readFileSync(CONTEXT_PATH, "utf8");
  const startIdx = current.indexOf(START_MARKER);
  const endIdx = current.indexOf(END_MARKER);
  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) return false;

  const newBlock = buildAutoBlock();
  const oldBlock = current.slice(startIdx, endIdx + END_MARKER.length);

  // So sánh bỏ qua dòng timestamp để tránh ghi đè vô ích khi cấu trúc file không đổi
  const stripTime = (s) => s.replace(/_Tự động đồng bộ lúc: `[^`]+`[^\n]*\n/, "");
  if (stripTime(oldBlock) === stripTime(newBlock)) {
    return false;
  }

  const updated =
    current.slice(0, startIdx) +
    newBlock +
    current.slice(endIdx + END_MARKER.length);
  fs.writeFileSync(CONTEXT_PATH, updated, "utf8");
  return true;
}

async function readStdinSafe(timeoutMs = 500) {
  if (process.stdin.isTTY) return "";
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

async function main() {
  const args = new Set(process.argv.slice(2));

  if (args.has("--hook-session-start")) {
    await readStdinSafe(200);
    const response = {
      injectSteps: [
        {
          systemMessage: {
            systemMessage:
              "Môi trường AI LHU Mini Mart (Solo Founder — Production 2026) đã kích hoạt. Đọc nhanh docs/CONTEXT.md để nắm trạng thái hiện tại. AI có toàn quyền chủ động kiến trúc full-stack, sáng tạo UX/UI chuẩn 2026 và tối ưu bảo mật/hiệu năng; sau khi hoàn tất milestone thì ghi đè tại chỗ vào docs/CONTEXT.md (<= 150 dòng).",
          },
        },
      ],
    };
    process.stdout.write(JSON.stringify(response));
    return;
  }

  if (args.has("--hook-post-tool")) {
    try {
      const raw = await readStdinSafe(300);
      let skip = false;
      if (raw.trim()) {
        try {
          const payload = JSON.parse(raw);
          const targetPath =
            payload?.toolCall?.args?.Path ||
            payload?.toolCall?.args?.path ||
            "";
          if (typeof targetPath === "string" && toPosix(targetPath).endsWith("docs/CONTEXT.md")) {
            skip = true;
          }
        } catch {
          // Bỏ qua lỗi parse JSON nếu có
        }
      }
      if (!skip) {
        syncContextFile();
      }
    } catch {
      // Không bao giờ làm lỗi tool call chính của agent
    }
    process.stdout.write("{}");
    return;
  }

  // Chế độ chạy tay từ terminal
  const changed = syncContextFile();
  process.stdout.write(
    changed
      ? "[sync-context] Đã cập nhật ghi đè bản đồ code trong docs/CONTEXT.md.\n"
      : "[sync-context] Cấu trúc file chưa thay đổi — docs/CONTEXT.md đã đồng bộ.\n"
  );
}

main().catch(() => {
  if (process.argv.includes("--hook-post-tool")) {
    process.stdout.write("{}");
  }
});
