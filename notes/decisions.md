# nestmore decisions and limitations

This file records the design decisions behind the [requirements](requirements.md),
known limitations, and work that is not done yet.

## Tokens

**Branded keys.** A typed token is its key intersected with a type-only brand:
`Token<T, K> = K & { readonly [valueType]: T }`. The brand symbol is only
declared, so nothing is added at runtime. NestJS sees the plain key, and the
literal type of the key stays visible in hovers and error messages.

**Curried construction.** `token<T>()(key)` takes the value type explicitly and
infers the key. TypeScript cannot take one type argument explicitly and infer
another in the same call, so the two steps are separate calls.

**Required brand.** The brand property is required, so a plain string is never
accepted where a typed token is expected.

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

## Compatibility

**NestJS 10 to 12.** The injection token, factory provider, and optional
dependency types are the same in NestJS 10, 11, and 12, and the
`@nestjs/config` APIs nestmore relies on are the same in versions 3, 4, and 12.

**ESM and CommonJS builds.** NestJS 10 and 11 applications are CommonJS, and
NestJS 12 is ESM-only, so the package ships both formats.

**String config namespaces on NestJS 10.** `registerAs` in `@nestjs/config` 3
accepts only string namespaces. Version 4 and later also accept symbols.

## Limitations

**Constructor parameters are not checked.** TypeScript passes no type
information to parameter decorators, so `@Inject(TOKEN)` cannot check the
parameter's declared type. The `TokenValue` type keeps the declared type in
sync with the token, but it does not prevent a wrong annotation.

## Not built yet

- Typed `forRootAsync({ inject, useFactory })` options for dynamic modules.
- Typed `ModuleRef.get` and testing overrides.
- A lint rule that checks `@Inject(TOKEN)` parameters against the token type.
