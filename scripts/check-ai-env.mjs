#!/usr/bin/env node
/**
 * check-ai-env.mjs — Kiểm tra sức khỏe môi trường AI & phát hiện lệch tài liệu (Doc Drift).
 *
 * Kiểm tra 6 hạng mục:
 *   1. Đủ bộ tài liệu nền (AGENTS.md + 8 tài liệu sống trong docs/).
 *   2. docs/CONTEXT.md không vượt quá 150 dòng.
 *   3. Đồng bộ 100% module/feature thực tế trên ổ cứng với docs/modules/README.md.
 *   4. Mọi đường dẫn tham chiếu trong .agents/skills/<name>/SKILL.md đều còn tồn tại thật.
 *   5. Không có file tài liệu rác (SUMMARY*.md, NOTES*.md, *_OLD.md...).
 *   6. Không có file .env thật nào đang bị theo dõi/staged trong Git.
 *
 * Chạy tay: node scripts/check-ai-env.mjs
 */

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");

const REQUIRED_FILES = [
  "AGENTS.md",
  "docs/CONTEXT.md",
  "docs/DOMAIN_CONTEXT.md",
  "docs/business-rules.md",
  "docs/database-erd.md",
  "docs/architecture.md",
  "docs/modules/README.md",
  "docs/ux-ui-spec.md",
  "docs/RUNBOOK.md",
  "docs/TASKS.md",
  "docs/adr/README.md",
];

const BLOAT_PATTERN =
  /^(SUMMARY|NOTES|CHANGELOG_AI|PLAN_NEW|TODO_AI|AI_NOTES|REPORT_AI|.*_OLD|.*_BACKUP|.*_v\d+)\.md$/i;

const PATH_PREFIXES = [
  "docs/",
  "services/",
  "apps/",
  "packages/",
  "deploy/",
  "scripts/",
  ".agents/",
];

function listSubdirs(relDir) {
  const absDir = path.join(ROOT, relDir);
  if (!fs.existsSync(absDir)) return [];
  return fs
    .readdirSync(absDir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && !e.name.startsWith("__") && !e.name.startsWith("."))
    .map((e) => e.name)
    .sort();
}

function isRealEnvFile(relPath) {
  const base = path.basename(relPath);
  if (base.endsWith(".example") || base.endsWith(".sample") || base.endsWith(".template")) {
    return false;
  }
  return base === ".env" || base.startsWith(".env.");
}

function checkGitEnvExposure(errors) {
  if (!fs.existsSync(path.join(ROOT, ".git"))) return;
  try {
    const tracked = execFileSync("git", ["ls-files"], {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    })
      .split(/\r?\n/)
      .filter(Boolean);

    const staged = execFileSync("git", ["diff", "--cached", "--name-only"], {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    })
      .split(/\r?\n/)
      .filter(Boolean);

    const badEnv = new Set([...tracked, ...staged].filter(isRealEnvFile));
    for (const f of badEnv) {
      errors.push(`LỘ BÍ MẬT GIT: File môi trường thật "${f}" đang nằm trong Git/staging!`);
    }
  } catch {
    // Bỏ qua nếu môi trường không có git
  }
}

function checkSkillPaths(errors) {
  const skillsRoot = path.join(ROOT, ".agents", "skills");
  if (!fs.existsSync(skillsRoot)) {
    errors.push("Thiếu thư mục .agents/skills/");
    return;
  }

  const skillDirs = fs
    .readdirSync(skillsRoot, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();

  const codeSpanRegex = /`([^`\r\n]+)`/g;

  for (const skill of skillDirs) {
    const skillPath = path.join(skillsRoot, skill, "SKILL.md");
    if (!fs.existsSync(skillPath)) {
      errors.push(`Skill "${skill}" thiếu file SKILL.md`);
      continue;
    }

    const content = fs.readFileSync(skillPath, "utf8");
    if (!content.startsWith("---\n") && !content.startsWith("---\r\n")) {
      errors.push(`Skill "${skill}/SKILL.md" thiếu YAML frontmatter`);
    }

    let match;
    while ((match = codeSpanRegex.exec(content)) !== null) {
      const token = match[1].trim();
      if (token.includes(" ") || token.includes("*") || token.includes("<") || token.includes("00XX")) {
        continue;
      }
      const isTrackedRepoPath =
        PATH_PREFIXES.some((p) => token.startsWith(p)) ||
        token === "docker-compose.yml" ||
        token === "AGENTS.md";

      if (!isTrackedRepoPath || isRealEnvFile(token)) continue;

      const cleanRel = token.replace(/\/+$/, "");
      const targetAbs = path.join(ROOT, cleanRel);
      if (!fs.existsSync(targetAbs)) {
        errors.push(`Đường dẫn hỏng trong .agents/skills/${skill}/SKILL.md: "${token}" không tồn tại`);
      }
    }
  }
}

function checkModulesSync(errors) {
  const mapPath = path.join(ROOT, "docs", "modules", "README.md");
  if (!fs.existsSync(mapPath)) return;

  const mapText = fs.readFileSync(mapPath, "utf8");

  const apiModules = listSubdirs("services/api/app/modules");
  for (const mod of apiModules) {
    if (!mapText.includes(`\`${mod}\``)) {
      errors.push(`Lệch bản đồ: Backend module "services/api/app/modules/${mod}" chưa có trong docs/modules/README.md`);
    }
  }

  const customerFeatures = listSubdirs("apps/customer/src/features");
  for (const feat of customerFeatures) {
    if (!mapText.includes(`\`${feat}\``)) {
      errors.push(`Lệch bản đồ: Customer feature "apps/customer/src/features/${feat}" chưa có trong docs/modules/README.md`);
    }
  }

  const managementFeatures = listSubdirs("apps/management/src/features");
  for (const feat of managementFeatures) {
    if (!mapText.includes(`\`${feat}\``)) {
      errors.push(`Lệch bản đồ: Management feature "apps/management/src/features/${feat}" chưa có trong docs/modules/README.md`);
    }
  }

  // Kiểm tra chiều ngược: module Backend được ghi trong bảng còn tồn tại trên ổ cứng không
  const apiSet = new Set(apiModules);
  const rowRegex = /^\|\s*`([a-z0-9_]+)`\s*\|/gm;
  let m;
  while ((m = rowRegex.exec(mapText)) !== null) {
    const docMod = m[1];
    if (!apiSet.has(docMod)) {
      errors.push(`Module ma trong docs/modules/README.md: "${docMod}" không còn tồn tại trong services/api/app/modules/`);
    }
  }
}

function checkBloatFiles(warnings) {
  const dirsToScan = [ROOT, path.join(ROOT, "docs")];
  for (const dir of dirsToScan) {
    if (!fs.existsSync(dir)) continue;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isFile()) continue;
      if (BLOAT_PATTERN.test(entry.name)) {
        const rel = path.relative(ROOT, path.join(dir, entry.name)).split(path.sep).join("/");
        warnings.push(`Phát hiện file tài liệu rác tiềm ẩn: "${rel}" — nên gộp vào docs/ chuẩn và xóa.`);
      }
    }
  }
}

export function runAiEnvChecks() {
  const errors = [];
  const warnings = [];

  // 1. Đủ tài liệu nền
  for (const rel of REQUIRED_FILES) {
    if (!fs.existsSync(path.join(ROOT, rel))) {
      errors.push(`Thiếu tài liệu nền bắt buộc: ${rel}`);
    }
  }

  // 2. Giới hạn 150 dòng cho docs/CONTEXT.md
  const contextPath = path.join(ROOT, "docs", "CONTEXT.md");
  if (fs.existsSync(contextPath)) {
    const lineCount = fs.readFileSync(contextPath, "utf8").split(/\r?\n/).length;
    if (lineCount > 150) {
      errors.push(`docs/CONTEXT.md đang có ${lineCount} dòng (vượt giới hạn 150 dòng) — cần rút gọn tại chỗ.`);
    }
  }

  // 3. Đồng bộ module
  checkModulesSync(errors);

  // 4. Đường dẫn trong skills
  checkSkillPaths(errors);

  // 5. File rác
  checkBloatFiles(warnings);

  // 6. Lộ .env trong Git
  checkGitEnvExposure(errors);

  return { ok: errors.length === 0, errors, warnings };
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectRun) {
  const { ok, errors, warnings } = runAiEnvChecks();
  if (ok && warnings.length === 0) {
    process.stdout.write("[check-ai-env] OK — Môi trường AI & toàn bộ tài liệu đang đồng bộ 100% (0 lỗi, 0 cảnh báo).\n");
    process.exit(0);
  }

  if (errors.length > 0) {
    process.stdout.write(`[check-ai-env] PHÁT HIỆN ${errors.length} LỖI CẦN SỬA:\n`);
    for (const err of errors) {
      process.stdout.write(`  - [ERROR] ${err}\n`);
    }
  }
  if (warnings.length > 0) {
    process.stdout.write(`[check-ai-env] CÓ ${warnings.length} CẢNH BÁO:\n`);
    for (const w of warnings) {
      process.stdout.write(`  - [WARN] ${w}\n`);
    }
  }
  process.exit(ok ? 0 : 1);
}
