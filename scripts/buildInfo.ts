import { execSync } from "node:child_process";

function git(cmd: string): string {
  try {
    return execSync(cmd, { encoding: "utf8" }).trim();
  } catch {
    return "";
  }
}

/** BUILD_INFO_SHA (CI: u PR = head větve) má přednost před GITHUB_SHA (merge ref u pull_request). */
export function buildSha(): string {
  return process.env.BUILD_INFO_SHA || process.env.GITHUB_SHA || git("git rev-parse HEAD") || "unknown";
}

/** Štítek sestavení: pr-N · větev · krátký SHA · čas v Europe/Prague. Vite ho vkládá jako __BUILD_INFO_LABEL__. */
export function buildInfoLabel(): string {
  const branch =
    process.env.GITHUB_HEAD_REF ||
    process.env.GITHUB_REF_NAME ||
    git("git rev-parse --abbrev-ref HEAD") ||
    "unknown";

  const sha = buildSha().slice(0, 7);

  const prNum =
    process.env.PR_NUMBER || /^refs\/pull\/(\d+)\//.exec(process.env.GITHUB_REF ?? "")?.[1] || "";

  const built = new Date().toLocaleString("cs-CZ", {
    timeZone: "Europe/Prague",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  });

  return [prNum && `pr-${prNum}`, branch, sha, built].filter(Boolean).join(" · ");
}
