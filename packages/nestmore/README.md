# nestmore

Helpers for NestJS. The first ones cover typed tokens, factory providers,
constructor injection, config, and request validation.

nestmore checks NestJS dependency injection at compile time. Tokens carry the
type of the value they provide, factory parameters follow their `inject` list,
and config namespaces are validated and typed. Everything it builds is a plain
NestJS token or provider, so it can sit next to code written without it.

nestmore supports NestJS 10, 11, and 12, `@nestjs/config` 3, 4, and 12,
TypeScript 5.0 or later, and Node.js 22 or later.

## Install

```sh
npm install nestmore
```

## Tokens

`token` gives a key the type of the value it provides. The first call takes the
value type, and the second takes the key:

```ts
import { token } from "nestmore";

export const DB_URL = token<string>()("DB_URL");
export const DB = token<Database>()(Symbol("DB"));
```

At runtime a token is its key, so `DB_URL` is the string `"DB_URL"`, and its
type keeps the literal key. A token works anywhere NestJS accepts one, such as
`@Inject(DB)` and `moduleRef.get(DB)`.

A class token provides its instance type. `token` can also give an existing
class token a different type:

```ts
const AppConfig = token<TypedConfigService<AppConfigShape>>()(ConfigService);
```

## Providers

`provide` builds a provider and checks it against the token's type. For a
factory provider, the parameter types come from the `inject` list:

```ts
import { optional, provide } from "nestmore";

export const dbProvider = provide(DB, {
	inject: [DB_URL, Logger, optional(Metrics)],
	useFactory: (url, logger, metrics) => connect(url, { logger, metrics }),
	//           string  Logger  Metrics | undefined
});
```

Reordering `inject` without reordering the parameters is a type error, and so
is a factory that returns something other than a `Database`. The factory may be
async.

`provide` also builds value, class, and existing-token providers:

```ts
provide(DB_URL, { useValue: "postgres://localhost" });
provide(Logger, { useClass: ConsoleLogger });
provide(PRIMARY_DB, { useExisting: DB });
```

List the results in a module's `providers` as usual.

A plain string or symbol that was not given a type provides `unknown`.

## Constructor injection

`InjectToken` works like `@Inject`, and also checks that the parameter's type
accepts the token's value:

```ts
import { InjectToken } from "nestmore";

@Injectable()
export class UsersRepository {
	constructor(
		@InjectToken(DB) private readonly db: Database,
		@InjectToken(DB_URL) private readonly url: number, // type error: DB_URL is a string
	) {}
}
```

It takes a typed token, a class, or a config namespace. A plain string or symbol
provides `unknown`, so give it a type with `token` first. `InjectToken` is for
constructor parameters. Use `@Inject` for properties.

`TokenValue` reads the type from a token, so you do not have to repeat it:

```ts
import type { TokenValue } from "nestmore";

type Db = TokenValue<typeof DB>; // Database
```

NestJS's own `@Inject` accepts the same tokens, without the check.

## Dynamic modules

`factory` builds the options of `forRootAsync`, `registerAsync`, and similar
methods. As in `provide`, the parameter types come from the `inject` list, and
the module checks the result:

```ts
import { factory } from "nestmore";

DbModule.forRootAsync(
	factory({
		imports: [ConfigModule.forFeature(dbConfig)],
		inject: [dbConfig],
		useFactory: ({ host, port }) => ({ driver: "postgres", url: `${host}:${port}` }),
	}),
);
```

Use `provide` for a provider with a token of your own, and `factory` when the
module you configure owns the token. To set another option of the method, spread
the result: `{ isGlobal: true, ...factory({ ... }) }`.

### Your own modules

If you write the module with NestJS's `ConfigurableModuleBuilder`, pass the builder
to `buildModule` where you would call `build()`. The module's async method is then
typed by itself, without `factory`:

```ts
import { ConfigurableModuleBuilder, Module } from "@nestjs/common";

import { buildModule, provide } from "nestmore";

const { ConfigurableModuleClass, MODULE_OPTIONS_TOKEN } = buildModule(
	new ConfigurableModuleBuilder<DbModuleOptions>().setClassMethodName("forRoot"),
);

@Module({
	providers: [
		provide(DB, {
			inject: [MODULE_OPTIONS_TOKEN],
			useFactory: (options) => connect(options.url), // DbModuleOptions
		}),
	],
	exports: [DB],
})
export class DbModule extends ConfigurableModuleClass {}

DbModule.forRootAsync({
	imports: [ConfigModule.forFeature(dbConfig)],
	inject: [dbConfig],
	useFactory: ({ host, port }) => ({ driver: "postgres", url: `${host}:${port}` }),
});
```

The options token carries the type of the options, so it works with `provide` and
`InjectToken`. A plain string or symbol in `inject` provides `unknown`, as it does in
`provide`.

To override the async method in the module class, type its parameter as
`typeof ASYNC_OPTIONS_TYPE`, as in NestJS. This needs TypeScript 5.4 or later.

## Config

`nestmore/config` validates config namespaces with any
[Standard Schema](https://standardschema.dev) library, such as Zod, Valibot, or
ArkType. Wrap the load function with `validated` and pass the
result to `registerAs`:

```ts
import { registerAs } from "@nestjs/config";
import { z } from "zod";

import { validated } from "nestmore/config";

export const dbConfig = registerAs(
	"db",
	validated(z.object({ host: z.string(), port: z.coerce.number() }), () => ({
		host: process.env.DB_HOST!,
		port: process.env.DB_PORT,
	})),
);
```

The namespace's type is the schema's output. When validation fails, the factory
rejects with a `ConfigValidationError` that lists every issue, and the
application fails to start.

The load function returns the schema's input type. TypeScript types every
environment variable as `string | undefined`, so a required string needs `!`. A
missing variable still fails validation at startup.

On NestJS 10, `@nestjs/config` 3 accepts only string namespaces. Later versions
also accept symbols.

### Injecting a namespace

`InjectToken` takes the namespace, and `TokenValue` reads the type of the config
from it:

```ts
import { InjectToken } from "nestmore";
import type { TokenValue } from "nestmore";

type DbConfig = TokenValue<typeof dbConfig>; // { host: string; port: number }

@Injectable()
export class DbHealth {
	constructor(@InjectToken(dbConfig) private readonly config: DbConfig) {}
}
```

The namespace is a normal `registerAs` result, so `@Inject(dbConfig.KEY)` works
too.

List a namespace in a factory's `inject` list to receive its validated value:

```ts
provide(DB, {
	inject: [dbConfig],
	useFactory: ({ host, port }) => connect(`postgres://${host}:${port}`),
});
```

The key of a `validated` namespace carries the same type, so it works in
`inject` and `InjectToken` too. Export it as a constant to keep the name
`dbConfig` free for parameters:

```ts
export const DB_CONFIG = dbConfig.KEY;

provide(DB, {
	inject: [DB_CONFIG],
	useFactory: (dbConfig) => connect(`postgres://${dbConfig.host}:${dbConfig.port}`),
});
```

Without `validated`, `registerAs` types the key as a plain string, which
provides `unknown`. List the namespace itself instead.

The type can also start from a token. Declare the token first, then point it at
the namespace. A namespace whose value does not fit the token is a type error:

```ts
type DbOptions = {
	readonly host: string;
	readonly port: number;
};

export const DB_OPTIONS = token<DbOptions>()("DB_OPTIONS");

provide(DB_OPTIONS, { useExisting: dbConfig });
```

### Typed `ConfigService`

`TypedConfigService` types `get` and `getOrThrow` by dot path. Describe the
loaded namespaces with `ConfigShape`, and give `ConfigService` that type with
`token`:

```ts
import { ConfigService } from "@nestjs/config";

import { token } from "nestmore";
import type { ConfigShape, TypedConfigService } from "nestmore/config";

type AppConfigShape = ConfigShape<{ db: typeof dbConfig }>;

export const AppConfig = token<TypedConfigService<AppConfigShape>>()(ConfigService);

provide(PORT, {
	inject: [AppConfig],
	useFactory: (config) => config.getOrThrow("db.port"), // number
});
```

`get` includes `undefined` in its result when the value can be missing. Pass a
default to remove it:

```ts
config.get("db.pool.max"); // number | undefined
config.get("db.pool.max", 10); // number
```

On NestJS 10, `ConfigService` looks a path up in the environment variables
before the config namespaces. If a variable has the same name as a namespace,
`get("db")` returns the variable, a string. Windows ignores case in variable
names, so `DB` also matches `db`. Paths inside a namespace, such as `"db.port"`,
are not affected. Give the namespace a name that no variable uses.

## Request validation

`nestmore/http` has counterparts of `@Body`, `@Query`, and `@Param` that take a
Standard Schema. They validate the value, pass the schema's output to the
handler, and check that the parameter's type accepts it:

```ts
import { z } from "zod";

import { ValidBody, ValidParam, ValidQuery } from "nestmore/http";

const UpdateUserSchema = z.object({ name: z.string(), age: z.number().optional() });
type UpdateUser = z.infer<typeof UpdateUserSchema>;

@Controller("users")
export class UsersController {
	@Patch(":id")
	update(
		@ValidParam("id", z.coerce.number()) id: number,
		@ValidBody(UpdateUserSchema) user: UpdateUser,
		@ValidQuery("notify", z.enum(["yes", "no"]).default("no")) notify: "yes" | "no",
	) {}
}
```

Pass only a schema to validate the whole body, query, or set of route parameters.
Pass a property name first to validate one property. Query and route parameters
arrive as strings, so use a schema that converts them, such as
`z.coerce.number()`.

An invalid value is answered with status 400 and a message for each issue:

```json
{
	"statusCode": 400,
	"error": "Bad Request",
	"message": ["name: Invalid input: expected string, received undefined"]
}
```

To answer in another form, catch `BadRequestException` in an exception filter.
Its `cause` holds the schema's issues.

The handler must be a public method. TypeScript cannot check the parameters of a
private one, so the decorator reports a type error there.

On NestJS 12, `@Body({ schema })` with `StandardSchemaValidationPipe` also
validates with a schema. The nestmore decorators validate without that pipe, and
do not pass the schema on to other pipes or tools.

## License

[MIT](../../LICENSE)
