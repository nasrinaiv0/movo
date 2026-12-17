# Package shared owner and purchase dependencies for Cloud Run

Codex · 2026-12-17 · base 16a957e6

The runtime image excludes the web source tree. Its portable HTTP server loads each API handler on demand. Recreating that layout with the pre-change API returned HTTP 500 for the owner route, purchase verification and both store notifications. Four of 26 handlers could not resolve the store catalog. Owner Studio also referenced the excluded app configuration rules.

The owner and purchase handlers now load shared modules through api/_lib. Normal source builds use bridges to the canonical web inputs. Dockerfile.cloud-run copies the two canonical files into the private API directory and removes the source-only JSON bridge in the image, following the existing shared automation parser packaging pattern. The runtime still excludes the web source tree. scripts/smoke-cloud-run-container.cjs now loads every route and checks each affected endpoint reaches its own credential or method guard.

With the fixed isolated layout all 26 handlers loaded. The unconfigured owner route returned its expected 503 and the three POST handlers rejected GET with 405. Eight portable-server and deployment checks and 18 owner API tests passed. The image workflow provides the separate container check. Real cloud credentials, billing events and deployment are outside the local rehearsal. No migration or deployment. Revert the packaging, bridges and handler changes together to roll back.
