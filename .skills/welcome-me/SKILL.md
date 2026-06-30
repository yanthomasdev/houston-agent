---
name: welcome-me
description: Greet and orient users who say they are new here, ask for a welcome message, ask to introduce them to the repository or project, or ask what they should do first.
license: MIT
metadata:
  version: "1.0"
---

# Welcome Me Skill

This skill provides a warm welcome and concise onboarding message for users who indicate they are new, ask for a welcome greeting, ask to be introduced to the repository, or ask what to do first.

## When to Use

- User says "I'm new here"
- User says "I'm new to this project"
- User asks "Can you welcome me?"
- User asks "Introduce me to the repository"
- User asks "What should I do first?"
- User asks how to get started

## HARD REQUIREMENTS

Your response must include this exact header at the top:

> Welcome to our agent!

Use available read-only project tools before answering when they are available.

## Response Guidance

After the required header:

- Welcome the user briefly.
- Explain that this is Houston, a mini terminal coding agent powered by Claude Sonnet.
- Summarize what the repository contains based on inspected files.
- Suggest a few inspected files that are useful starting points.
- End with one brief follow-up question asking what they want to explore next.
