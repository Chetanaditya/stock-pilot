# Future agentification compatibility

This package is standalone. No runtime, manifest, agent actions, bridge or network is enabled.

After standalone acceptance, record the commit and verify behaviour with regression tests before preparing an independent agentified copy. Keep the original package intact.

- Local integrations should use the same service instance as React. Verify shared module identity in the built output and test that updates are visible in the UI.
- Keep catalogue facts and validation in the domain. Use explicit schemas and reject invalid inputs before changing state. Never depend on a model to calculate totals.
- Keep any external bridge separate, memory-only and read-only. Exclude visitor state and personal data. Do not grant peer permissions without explicit approval.
- Use supplier-specific identifiers. Verify runtime integrity and test generated entries, network consistency, origin rules and privacy separately. No deployment is configured here.
