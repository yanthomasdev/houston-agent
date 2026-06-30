import { Box, Text } from "ink";
import { formatSkillSummary } from "../skills.ts";

type SkillsProps = {
  skillNames: string[];
};

export function Skills({ skillNames }: SkillsProps) {
  const summary = formatSkillSummary(skillNames);

  if (summary === null) {
    return null;
  }

  return (
    <Box flexShrink={0} width="100%">
      <Text color="gray">{summary}</Text>
    </Box>
  );
}
