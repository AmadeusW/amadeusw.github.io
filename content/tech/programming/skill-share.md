---
title: "Skill Share"
date: 2026-12-05T23:39:44-07:00
summary: "How to share skills across harnesses"
---

Curate a set of skills, whether your own or found on the internet.
Keep them in one place where they can be updated.
Your agent harnesses then reference that single source of truth in their work.
To do this, use symlinks. Any updates made in the cloned repo will be picked up by the harnesses.

```
mkdir -p ~/.claude/skills ~/.hermes/skills
ln -s /home/ama/src-cloned/asd-ste100-skill ~/.claude/skills/asd-ste100-skill
ln -s /home/ama/src-cloned/asd-ste100-skill ~/.hermes/skills/asd-ste100-skill
```

Note: If you ever rerun the command or update a link, add the -f and -n flags (ln -sfn ...) so it overwrites existing symlinks cleanly instead of nesting inside an existing target directory.

