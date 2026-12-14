# 2026-12-14 — Softer plans sheet

## Request

The owner shared the plans table in dark mode: "I am not fan of sharp edges. I want all smooth and softer."

## Change (`src/components/Plans.css`)

- **Rows:** no ruled divider lines. Rows are gently banded, with alternate rows tinted and rounded 12px at both ends.
- **Selected plan:** no more hard-edged tinted column. It shows as a rounded header pill (14px), with its checks in
  soft round chips in the plan's colour.
- **Table corners:** 22px, matching `--r-card`.
- **Scroll edges:** content scrolling inside the sheet fades out under the header and above the footer instead of
  being cut off by a flat line. The fade covers only the padding at rest.
- **Footer:** the hard rule above the action button is removed.

The motion is unchanged: background colour transitions only, and none with reduced motion.

## Validation

See the PR for results on the current head.
