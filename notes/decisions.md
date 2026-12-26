# nestmore decisions and limitations

This file records the design decisions behind the [requirements](requirements.md),
known limitations, and work that is not done yet.

## Tokens

**Branded keys.** A typed token is its key intersected with a type-only brand:
`Token<T, K> = K & { readonly "~nestmore.value": T }`. Nothing is added at
runtime. NestJS sees the plain key, and the literal type of the key stays
visible in hovers and error messages.

**String brand keys.** The brands use string keys rather than unique symbols.
A unique symbol is a different type in each copy of the package, so tokens
exported by a library built with one copy would not fit providers checked by
another. The `~` prefix sorts the brand after the key's own members in editor
completions.

**Curried construction.** `token<T>()(key)` takes the value type explicitly and
infers the key. TypeScript cannot take one type argument explicitly and infer
another in the same call, so the two steps are separate calls.

**Required brand.** The brand property is required, so a plain string is never
accepted where a typed token is expected.

## Providers

**One `provide` signature.** `provide` takes a union of the provider kinds, so a
type error names the option that is wrong. The names of the given options
select the return type.

**`factory` is separate from `provide`.** `provide` builds a provider for a token
and checks the result against it. In `forRootAsync` the module owns the token and
checks the result, so `factory` takes no token and returns options that are not a
provider.

**`buildModule` types a module at its source.** The module's author passes the
`ConfigurableModuleBuilder` to `buildModule`, and every caller of `forRootAsync` gets
typed parameters. The types cannot be added to NestJS itself: TypeScript does not let
an augmentation change the type of an existing property, and an added `build` overload
would reject working code in the whole program. Modules from other packages declare
their own option types, so `factory` covers those.

**`buildModule` converts the `inject` list.** It overrides the async method to replace
config namespaces with their keys, so they work there as they do in `provide`. It
reads the method's name from the builder's protected `staticMethodKey`, which is the
same in NestJS 10, 11, and 12.

**Lists without a known order are not checked.** The result of `factory` and NestJS's
`ASYNC_OPTIONS_TYPE` have an `inject` array instead of a tuple, so `buildModule`
accepts any factory parameters for them.

## Constructor injection

**`InjectToken` checks the parameter's type.** TypeScript passes the class and the
parameter's index to a constructor parameter decorator as types. `InjectToken`
looks the parameter up in the constructor's signature and compares its type with
the token's value type. This includes private parameters.

**Decorators get names of their own.** A nestmore decorator never has the same
name as the NestJS one it is based on, so an import cannot silently pick the
unchecked version.

## Runtime boundary

**NestJS is a peer dependency.** `InjectToken` and the request decorators call
NestJS's own decorators from the consumer's copy of `@nestjs/common`. The other
helpers build plain objects that NestJS already understands. The consumer's own
copy of NestJS does all resolution, so nestmore works across NestJS majors and
module formats without loading a second copy.

**One entry point per area.** The root entry point holds the token and provider
helpers. Other areas get their own subpath, such as `nestmore/config`, so an
import loads only the code and dependencies of the area it names.

**Native usage stays compatible.** Typed tokens and `provide` results work
anywhere NestJS accepts a token or a provider. Type checks come only from
nestmore's helpers. nestmore does not augment NestJS's own types.

## Config

**`validated` wraps the load function, and `registerAs` stays the consumer's.**
`registerAs` attaches the namespace key and the `asProvider` helper that
`ConfigModule` relies on. Keeping that call in the consumer's code means their own
`@nestjs/config` copy creates the namespace, and nestmore needs no runtime import
of it.

**Namespaces are used directly.** `provide` accepts a `registerAs` result in an
`inject` list, as `useExisting`, and as the provided token, and passes its `KEY`
to NestJS. It recognizes the result by its `KEY` and `asProvider` properties.

**A validated namespace has a typed `KEY`.** `registerAs` types `KEY` as a plain
string, but it adds `KEY` to the factory it receives and keeps the factory's type.
`validated` returns a factory with an optional, typed `KEY`, so the namespace's
key has both types. Without `validated`, only the namespace itself carries the
type.

**The type can start from the namespace or from a token.** `TokenValue` reads a
namespace's type. A token declared first checks the namespace through
`useExisting`.

**Validation is async.** A Standard Schema may validate asynchronously, so the
factory always returns a promise. NestJS resolves async config factories before
injecting them.

**Typed paths come from an explicit shape.** `registerAs` does not keep the
literal type of its namespace, so `ConfigShape` takes the namespaces keyed by
name. `TypedConfigService` reuses the `ConfigService` instance through a typed
token instead of subclassing it.

## Request validation

**The decorators validate by themselves.** `ValidBody`, `ValidQuery`, and
`ValidParam` attach a pipe with the schema to NestJS's own decorator, so they need
no global pipe and behave the same in NestJS 10, 11, and 12.

**The schema is not attached as NestJS 12 metadata.** With a global
`StandardSchemaValidationPipe`, the value would pass through the schema twice, and
a schema that converts its input can reject its own output.

**The error matches NestJS's.** An invalid value throws a `BadRequestException`
with the list of messages that `StandardSchemaValidationPipe` builds. The
exception's `cause` holds the issues.

**An oracle checks validation.** `packages/nestmore/test/http.oracle.test.ts` compares
the pipe with a model for generated schema results: valid, invalid, or failing, and
returned as a value, a promise, or another library's promise. Its gap check runs on
demand and not in CI, because it reports some changes that other tests cover, such as
the `error` field that only NestJS 10 and 11 leave out.

## Performance

**Type cost is tested.** The tests record how many type instantiations each helper
costs a consumer. The count is the same on every machine, so a test fails when one
grows by more than 5%. The config test has 390 paths, to catch a cost that grows with
the size of the config.

**A default value does not resolve every path.** TypeScript reads the type of
`defaultValue` before it knows the path, and would compute the value type of every
path in the config. `DefinedPathValue` delays that until the path is known.

**The validation pipe is synchronous when the schema is.** It returns a promise
only when the schema does. It looks for a `then` method and not for an instance of
`Promise`, because another library's promise would otherwise pass as a valid
result, and the handler would receive `undefined` without validation.

## Compatibility

**NestJS 10 to 12.** The injection token, factory provider, and optional
dependency types are the same in NestJS 10, 11, and 12, and the
`@nestjs/config` APIs nestmore relies on are the same in versions 3, 4, and 12.

**ESM and CommonJS builds.** NestJS 10 and 11 applications are CommonJS, and
NestJS 12 is ESM-only, so the package ships both formats.

**Subpaths without `exports` support.** The NestJS 10 application template uses
a module resolution mode that ignores `exports` when it looks up types.
`typesVersions` in the package manifest maps each subpath to its types for that
mode. The build generates the entries from the package's entry points.

**String config namespaces on NestJS 10.** `registerAs` in `@nestjs/config` 3
accepts only string namespaces. Version 4 and later also accept symbols. The
package README tells NestJS 10 users to use strings.

**Compat packages.** `compat/nest-10`, `compat/nest-11`, and `compat/nest-12` run
the shared suite in `compat/suite` against each NestJS version. They test the built
package through a workspace link, and the source package has NestJS 12 installed. The
NestJS 10 and 11 packages therefore redirect `@nestjs/common` to their own version,
with `dedupe` for Vitest and `paths` for TypeScript. `compat/nest-10` also
typechecks with TypeScript 5.0, the oldest supported version, and checks the
README examples with the compiler options of the NestJS 10 template.

## Limitations

**Injected properties are not checked.** `InjectToken` covers constructor
parameters only. A decorator cannot see the type of a private property.

**Overriding a `buildModule` async method needs TypeScript 5.4.** Older versions
report that NestJS's `ASYNC_OPTIONS_TYPE` does not fit the generic method. Calling the
method works from TypeScript 5.0.

**Environment variables need an assertion in `load`.** The function passed to
`validated` returns the schema's input type, and `process.env` values may be
`undefined`. A required string therefore needs `!`, although the schema checks
the value at startup.

## Not built yet

- Typed `ModuleRef.get` and testing overrides.
- Event handlers checked against a map of events.
