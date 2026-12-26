# nestmore requirements

nestmore is a set of helpers for NestJS. The first ones add compile-time checks
to dependency injection and config, without changing how NestJS resolves
providers at runtime. The [decisions](decisions.md) record why the requirements
take this shape.

## Typed tokens

- A token carries the type of the value it provides.
- A typed token keeps its key's literal type. The runtime value is the key
  itself: the same string, symbol, or class.
- Any NestJS injection token can be given a type, including a class token
  such as `ConfigService`.
- A plain string or symbol that was not given a type provides `unknown`.
- A class token provides its instance type.

## Providers

- `provide` builds factory, value, class, and existing-token providers.
- A factory's parameter types follow the order and tokens of its `inject`
  list. Reordering the list without reordering the parameters is a type error.
- An optional dependency provides its value type or `undefined`.
- The value a provider supplies must be assignable to its token's type.
- `factory` builds the async options of a dynamic module, with the same parameter
  types as `provide`. The module checks the result.
- `buildModule` builds a configurable module whose async method infers the factory's
  parameter types by itself. It accepts every option the NestJS method accepts.
- `provide` returns an ordinary NestJS provider object, which can be listed
  next to providers written without nestmore.

## Constructor injection

- `InjectToken` injects a token's value and checks that the parameter's declared
  type accepts it. NestJS's `@Inject` keeps working.

## Config

- A config namespace can be validated with any
  [Standard Schema](https://standardschema.dev) library. Its type is the
  schema's output type.
- A config namespace can be listed in a factory's `inject` list and provides
  its validated value.
- A namespace's type can be read from the namespace, and a namespace can be
  checked against a typed token.
- `ConfigService.get` can be typed by dot path for a set of namespaces.

## Request validation

- The body, query, and route parameters, or one property of them, can be validated
  with any Standard Schema library. The handler receives the schema's output.
- The parameter's declared type must accept the schema's output.
- An invalid value is answered with status 400 and a message for each issue.

## Performance

- A helper's type cost does not grow with the size of the application's config,
  apart from listing the config's paths once.
- A validated parameter adds no promise when its schema is synchronous.

## Compatibility

- NestJS 10, 11, and 12, with `@nestjs/config` 3, 4, and 12.
- Node.js 22 or later.
- TypeScript 5.0 or later.
- ESM and CommonJS consumers.
- Code written without nestmore keeps working unchanged next to code that uses
  it.
