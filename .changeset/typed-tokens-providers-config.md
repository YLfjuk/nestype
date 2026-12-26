---
"nestmore": minor
---

Add `token`, which gives an injection token the type of the value it provides, and `provide`, which checks a provider against its token and types a factory's parameters from its `inject` list. Add the `nestmore/config` entry point, which validates config namespaces with a Standard Schema and types `ConfigService` by dot path.
