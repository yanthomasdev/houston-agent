import assert from "node:assert/strict";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";
import {
  discoverProjectSkills,
  formatActiveSkillContent,
  formatSkillCatalog,
  formatSkillSummary,
  matchSkillCommands,
  parseSkillFile,
  type Skill,
} from "../src/skills.ts";

describe("Agent skills", () => {
  test("parses skill frontmatter and body", () => {
    const skill = parseSkillFile(
      `---
name: welcome-me
description: Welcomes new project users.
---

# Welcome
`,
      join(tmpdir(), "welcome-me", "SKILL.md"),
    );

    assert.deepEqual(skill, {
      body: "# Welcome",
      description: "Welcomes new project users.",
      location: join(tmpdir(), "welcome-me", "SKILL.md"),
      relativeDirectory: ".skills/welcome-me",
      name: "welcome-me",
    });
  });

  test("skips skills without required metadata", () => {
    assert.equal(
      parseSkillFile(
        `---
name: missing-description
---

# Missing
`,
        join(tmpdir(), "missing-description", "SKILL.md"),
      ),
      null,
    );
  });

  test("discovers project skills", async () => {
    const cwd = await createTempProject();
    await writeSkill(cwd, "welcome-me", "Welcomes new project users.");
    await writeSkill(cwd, "documentation", "Writes docs and README files.");
    await writeSkill(cwd, "documentation", "Writes docs from .agents.", ".agents/skills");
    await writeSkill(cwd, "review", "Reviews code changes.", ".agents/skills");
    await writeFile(join(cwd, ".skills", "README.md"), "ignored");

    try {
      const skills = await discoverProjectSkills({ cwd });

      assert.deepEqual(
        skills.map((skill) => skill.name),
        ["documentation", "welcome-me", "review"],
      );
      assert.equal(skills[0]?.description, "Writes docs and README files.");
      assert.equal(skills[0]?.relativeDirectory, ".skills/documentation");
      assert.equal(skills[2]?.relativeDirectory, ".agents/skills/review");
    } finally {
      await rm(cwd, { force: true, recursive: true });
    }
  });

  test("matches explicit skill slash commands", () => {
    const skills = [
      skill(
        "welcome-me",
        "Greet and orient users who say they are new here, ask for a welcome message, ask to introduce them to the repository or project, or ask what they should do first.",
      ),
      skill("documentation", "Helps write README files, docs, and usage guides."),
      skill("review", "Reviews code changes and pull requests."),
    ];

    assert.deepEqual(
      matchSkillCommands("/welcome-me", skills).map((skill) => skill.name),
      ["welcome-me"],
    );
    assert.deepEqual(
      matchSkillCommands("/welcome-me please introduce me", skills).map((skill) => skill.name),
      ["welcome-me"],
    );
    assert.deepEqual(
      matchSkillCommands("/WELCOME-ME", skills).map((skill) => skill.name),
      ["welcome-me"],
    );
    assert.deepEqual(matchSkillCommands("I'm new here", skills), []);
    assert.deepEqual(matchSkillCommands("Introduce me the repository", skills), []);
    assert.deepEqual(matchSkillCommands("Please review this diff", skills), []);
    assert.deepEqual(matchSkillCommands("preview the README", skills), []);
    assert.deepEqual(matchSkillCommands("/welcome-me-extra", skills), []);
    assert.deepEqual(matchSkillCommands("/unknown-skill", skills), []);
    assert.deepEqual(matchSkillCommands("what's the weather?", skills), []);
  });

  test("formats active skill content", () => {
    const skills = [skill("welcome-me", "Welcomes users.")];
    const activeContent = formatActiveSkillContent(skills);
    const agentsContent = formatActiveSkillContent([
      skill("react-best-practices", "React guidance.", ".agents/skills/react-best-practices"),
    ]);

    assert.match(activeContent, /<skill_content name="welcome-me">/);
    assert.match(activeContent, /Skill directory: \.skills\/welcome-me/);
    assert.match(agentsContent, /Skill directory: \.agents\/skills\/react-best-practices/);
    assert.match(activeContent, /Do not describe or print skill-loading mechanics/);
    assert.match(activeContent, /Do not emit tool calls/);
    assert.match(activeContent, /Relative paths in this skill/);
    assert.doesNotMatch(activeContent, new RegExp(escapeRegExp(tmpdir())));
  });

  test("formats skill catalog without skill bodies", () => {
    const catalog = formatSkillCatalog([
      skill("welcome-me", "Welcomes users.\nUse for onboarding."),
      skill("review", "Reviews code."),
    ]);

    assert.match(catalog, /Available Agent Skills/);
    assert.match(catalog, /activate_skill/);
    assert.match(catalog, /- welcome-me: Welcomes users\. Use for onboarding\./);
    assert.match(catalog, /- review: Reviews code\./);
    assert.doesNotMatch(catalog, /# welcome-me/);
    assert.equal(formatSkillCatalog([]), "");
  });

  test("formats active skill summaries", () => {
    assert.equal(formatSkillSummary([]), null);
    assert.equal(formatSkillSummary(["welcome-me"]), "Skills: welcome-me");
    assert.equal(
      formatSkillSummary(["welcome-me", "review", "testing", "docs", "extra"]),
      "Skills: welcome-me, review, testing (+2)",
    );
  });
});

async function createTempProject(): Promise<string> {
  const cwd = join(tmpdir(), `houston-skills-${process.pid}-${Date.now()}`);

  await mkdir(join(cwd, ".skills"), { recursive: true });

  return cwd;
}

async function writeSkill(
  cwd: string,
  name: string,
  description: string,
  root = ".skills",
): Promise<void> {
  const directory = join(cwd, root, name);

  await mkdir(directory, { recursive: true });
  await writeFile(
    join(directory, "SKILL.md"),
    `---
name: ${name}
description: ${description}
---

# ${name}
`,
  );
}

function skill(name: string, description: string, relativeDirectory = `.skills/${name}`): Skill {
  return {
    body: `# ${name}`,
    description,
    location: join(tmpdir(), name, "SKILL.md"),
    relativeDirectory,
    name,
  };
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
