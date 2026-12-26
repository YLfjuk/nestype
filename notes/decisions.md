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

## Runtime boundary

**No runtime dependency on NestJS.** nestmore only builds plain objects that
NestJS already understands, and it imports NestJS types only. The consumer's
own copy of NestJS does all resolution, so nestmore works across NestJS majors
and module formats without loading a second copy.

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

**Constructor parameters are not checked.** NestJS's `@Inject(TOKEN)` does not
check the parameter's declared type. The `TokenValue` type keeps the declared
type in sync with the token, but it does not prevent a wrong annotation.

**Environment variables need an assertion in `load`.** The function passed to
`validated` returns the schema's input type, and `process.env` values may be
`undefined`. A required string therefore needs `!`, although the schema checks
the value at startup.

## Not built yet

- Typed `forRootAsync({ inject, useFactory })` options for dynamic modules.
- Typed `ModuleRef.get` and testing overrides.
- A lint rule that checks `@Inject(TOKEN)` parameters against the token type.
