# Contributing

This source is licensed under Apache-2.0. Keep this repository, examples and deployments private until the owner authorizes publication. Use the development commands in README.md. Make changes in a private branch. Never include .env files, customer content, credentials, model logs or the data directory.

## Structure

- web/ contains the React TypeScript interface. Keep network calls same-origin.
- shared/schema.mjs holds request schemas. Validate new commands at the server boundary.
- server/index.mjs handles transport, session and membership checks. actions.mjs owns authorized mutations.
- server/db.mjs owns transactions, migrations and secrets. Add a numbered SQL migration for persistent changes.
- server/worker.mjs owns job eligibility, transitions, reservations and recovery. context.mjs owns retrieval boundaries.
- server/models.mjs and tools.mjs handle external boundaries. Add provider protocol tests and explicit tool gates.
- test/ contains self-contained API and browser workflows. Never use production credentials or customer data.
- build.mjs and portable.mjs rebuild the release artifacts.

Every change should include a focused test, permissions review, accessible keyboard behavior and an update to any affected documentation. Preserve the version-bound approval rules. Run build, type checks, integration tests and browser tests before sharing a patch. Record browser or external dependencies and any tests you could not perform. Do not commit edits to generated bundles without their matching source. Keep third-party notices with redistributed builds.
