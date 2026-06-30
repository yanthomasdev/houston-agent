import type { Dirent } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parse as parseYaml } from "yaml";

export type Skill = {
  body: string;
  description: string;
  relativeDirectory: string;
  location: string;
  name: string;
};

type DiscoverProjectSkillsOptions = {
  cwd: string;
};

const VISIBLE_SKILL_COUNT = 3;
const PROJECT_SKILL_ROOTS = [".skills", ".agents/skills"];

export async function discoverProjectSkills({
  cwd,
}: DiscoverProjectSkillsOptions): Promise<Skill[]> {
  const skills = new Map<string, Skill>();

  for (const relativeRoot of PROJECT_SKILL_ROOTS) {
    const skillsRoot = join(cwd, relativeRoot);
    let entries: Dirent[];

    try {
      entries = await readdir(skillsRoot, { withFileTypes: true });
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "ENOENT") {
        continue;
      }

      throw error;
    }

    for (const entry of entries.sort((left, right) => left.name.localeCompare(right.name))) {
      if (!entry.isDirectory()) {
        continue;
      }

      const location = resolve(skillsRoot, entry.name, "SKILL.md");

      try {
        const skill = parseSkillFile(
          await readFile(location, "utf8"),
          location,
          `${relativeRoot}/${entry.name}`,
        );

        if (skill !== null && !skills.has(skill.name)) {
          skills.set(skill.name, skill);
        }
      } catch (error) {
        if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) {
          throw error;
        }
      }
    }
  }

  return [...skills.values()];
}

export function parseSkillFile(
  content: string,
  location: string,
  relativeDirectory?: string,
): Skill | null {
  const frontmatter = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);

  if (frontmatter === null) {
    return null;
  }

  let metadata: unknown;

  try {
    metadata = parseYaml(frontmatter[1] ?? "");
  } catch {
    return null;
  }

  if (metadata === null || typeof metadata !== "object" || Array.isArray(metadata)) {
    return null;
  }

  const name = getFrontmatterString(metadata, "name");
  const description = getFrontmatterString(metadata, "description");

  if (name.length === 0 || description.length === 0) {
    return null;
  }

  return {
    body: content.slice(frontmatter[0].length).trim(),
    description,
    location: resolve(location),
    relativeDirectory: relativeDirectory ?? `.skills/${name}`,
    name,
  };
}

export function matchSkillCommands(prompt: string, skills: readonly Skill[]): Skill[] {
  const commandSkillName =
    prompt
      .trimStart()
      .toLowerCase()
      .match(/^\/([a-z0-9][a-z0-9-]*)(?:\s|$)/)?.[1] ?? null;

  if (commandSkillName === null) {
    return [];
  }

  return skills.filter((skill) => skill.name.toLowerCase() === commandSkillName);
}

export function formatActiveSkillContent(skills: readonly Skill[]): string {
  if (skills.length === 0) {
    return "";
  }

  return `These Agent Skills are active for the user's prompt. Follow their instructions. Do not describe or print skill-loading mechanics unless the user asks about them. Do not emit tool calls, tool responses, XML tool markup, or system reminders.\n\n<active_skills>\n${skills
    .map(
      (skill) =>
        `<skill_content name="${escapeXml(skill.name)}">\n${skill.body}\n\nSkill directory: ${escapeXml(
          skill.relativeDirectory,
        )}\nRelative paths in this skill are relative to the skill directory.\n</skill_content>`,
    )
    .join("\n")}\n</active_skills>`;
}

export function formatSkillCatalog(skills: readonly Skill[]): string {
  if (skills.length === 0) {
    return "";
  }

  return `Available Agent Skills. When a task matches a skill's description, call the activate_skill tool with the skill's exact name before proceeding.\n${skills
    .map((skill) => `- ${skill.name}: ${singleLine(skill.description)}`)
    .join("\n")}`;
}

export function formatSkillSummary(skillNames: readonly string[]): string | null {
  if (skillNames.length === 0) {
    return null;
  }

  const visibleSkillNames = skillNames.slice(0, VISIBLE_SKILL_COUNT);
  const hiddenSkillCount = skillNames.length - visibleSkillNames.length;

  return `Skills: ${visibleSkillNames.join(", ")}${
    hiddenSkillCount > 0 ? ` (+${hiddenSkillCount})` : ""
  }`;
}

function getFrontmatterString(metadata: object, key: string): string {
  const value = (metadata as Record<string, unknown>)[key];

  return typeof value === "string" ? value.trim() : "";
}

function escapeXml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function singleLine(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}
