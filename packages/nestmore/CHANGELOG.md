# nestmore

## 0.1.0

### Minor Changes

- 8033f08: Add `InjectToken`, which injects a token and checks that the constructor parameter's type accepts its value, and `factory`, which types the options of `forRootAsync` and similar methods.
- 4532418: Add the `nestmore/http` entry point with `ValidBody`, `ValidQuery`, and `ValidParam`, which validate request values with a Standard Schema and check that the parameter's type accepts the result.
- aefea18: Add `token`, which gives an injection token the type of the value it provides, and `provide`, which checks a provider against its token and types a factory's parameters from its `inject` list. Add the `nestmore/config` entry point, which validates config namespaces with a Standard Schema and types `ConfigService` by dot path.
