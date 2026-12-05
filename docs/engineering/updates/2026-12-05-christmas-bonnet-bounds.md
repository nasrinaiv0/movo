# Christmas bonnet geometry follow-up

The initial conservative bounding rectangle (including brim, pom-pom and strokes) crossed the top edge in seven plush placements and five guardian placements. A Python calculation identified the clipped cases. Fitted coordinates were adjusted; a source regression checks every rotated corner against the source viewBox. Existing monochrome sign-in styling is preserved rather than recoloring the entire mascot row; Christmas hats appear monochrome in that specific surface. Owner API test fixture now exercises boolean persistence and rejection of string values. No DB or permission changes.

Remaining: verify exact-head CI, actual per-expression fit and appearance on Home, picker, sign-in and recognition in mobile, tablet and desktop browser screenshots and native builds. Independent Claude review pending. Roll back by disabling the flag or reverting this branch. No production changes.
