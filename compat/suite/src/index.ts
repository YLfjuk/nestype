// Runs the same checks against the NestJS version of each compat package. The
// package passes in its own nestmore, NestJS, and test modules, so every check resolves
// providers with that version and reports to that package's test runner.
import type { StandardSchemaV1 } from "@standard-schema/spec";
import type * as Vitest from "vite-plus/test";

import type * as nestmore from "nestmore";
import type * as nestmoreConfig from "nestmore/config";
import type * as nestmoreHttp from "nestmore/http";

type Key = string | symbol | (abstract new (...args: never) => unknown);

type RootModule = {
	readonly module: new () => unknown;
	readonly imports?: Array<object>;
	readonly providers?: Array<object>;
};

type ApplicationContext = {
	get(token: Key, options?: { readonly strict: boolean }): unknown;
	close(): Promise<void>;
};

type HttpApplication = {
	listen(port: number): Promise<unknown>;
	getUrl(): Promise<string>;
	close(): Promise<void>;
};

type ModuleImport = NonNullable<nestmore.AsyncFactoryOptions<unknown, []>["imports"]>[number];

type ModuleBuilder = Parameters<
	typeof nestmore.buildModule<{ readonly url: string }, "register", "create", object>
>[0];

type ConfigFactory = () => Promise<Record<string, unknown>>;

// Methods, so each NestJS version's wider signatures fit.
type CompatModules = {
	readonly nestmore: object;
	readonly nestmoreConfig: object;
	readonly nestmoreHttp: object;
	readonly vitest: Pick<typeof Vitest, "describe" | "expect" | "it">;
	readonly NestFactory: {
		createApplicationContext(
			module: never,
			options: { readonly logger: false; readonly abortOnError: false },
		): Promise<ApplicationContext>;
		create(
			module: never,
			options: { readonly logger: false; readonly abortOnError: false },
		): Promise<HttpApplication>;
	};
	Controller(path: string): ClassDecorator;
	Post(path: string): MethodDecorator;
	readonly ConfigurableModuleBuilder: new () => {
		build(): {
			readonly ConfigurableModuleClass: { registerAsync(options: object): object };
			readonly MODULE_OPTIONS_TOKEN: string | symbol;
		};
	};
	readonly ConfigModule: {
		forFeature(config: ConfigFactory): Promise<object> | object;
		forRoot(options: {
			readonly isGlobal: boolean;
			readonly ignoreEnvFile: boolean;
			readonly load: Array<ConfigFactory>;
		}): object;
	};
	readonly ConfigService: abstract new (...args: never) => unknown;
	registerAs<T extends Record<string, unknown>>(
		token: string,
		factory: () => Promise<T>,
	): nestmore.ConfigNamespace<T> & (() => Promise<T>);
	/** Loads a package through its CommonJS entry point. */
	requireCommonJs(id: string): Record<string, unknown>;
};

type Database = {
	readonly url: string;
	readonly replicas: number | undefined;
};

class Logger {
	readonly name: string = "logger";
}

class Metrics {
	readonly count: number = 0;
}

class Repository {
	readonly db: Database;
	readonly port: number;

	constructor(db: Database, port: number) {
		this.db = db;
		this.port = port;
	}
}

// NestJS identifies the root module by its class.
// oxlint-disable-next-line typescript/no-extraneous-class
class AppModule {}

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null;

// A minimal Standard Schema that turns a port string into a number.
const DbSchema: StandardSchemaV1<
	{ readonly host: string; readonly port: string },
	{ readonly host: string; readonly port: number; readonly replicas?: number }
> = {
	"~standard": {
		version: 1,
		vendor: "compat",
		validate: (value) => {
			const host = isRecord(value) ? value["host"] : undefined;
			const port = Number(isRecord(value) ? value["port"] : undefined);

			return typeof host === "string" && Number.isInteger(port)
				? { value: { host, port } }
				: { issues: [{ message: "Expected a host and an integer port", path: ["port"] }] };
		},
	},
};

const NumberSchema: StandardSchemaV1<string, number> = {
	"~standard": {
		version: 1,
		vendor: "compat",
		validate: (value) =>
			Number.isNaN(Number(value))
				? { issues: [{ message: "Expected a number" }] }
				: { value: Number(value) },
	},
};

const keys = (module: object) => new Set(Object.keys(module));

export const defineCompatSuite = (modules: CompatModules) => {
	const { describe, expect, it } = modules.vitest;
	const { NestFactory, ConfigModule, ConfigService } = modules;
	// TypeScript cannot compare generic functions across copies of nestmore. Each
	// compat package checks the types of its own copy.
	const { buildModule, factory, InjectToken, optional, provide, token } =
		// oxlint-disable-next-line typescript/no-unsafe-type-assertion
		modules.nestmore as typeof nestmore;
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	const { ConfigValidationError, validated } = modules.nestmoreConfig as typeof nestmoreConfig;
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	const { ValidBody, ValidParam, ValidQuery } = modules.nestmoreHttp as typeof nestmoreHttp;

	const DB = token<Database>()("DB");
	const DB_OPTIONS = token<{ readonly host: string; readonly port: number }>()("DB_OPTIONS");
	const DB_URL = token<string>()("DB_URL");
	const PRIMARY_DB = token<Database>()(Symbol("PRIMARY_DB"));
	const MISSING = token<number>()("MISSING");
	const PORT = token<number>()("PORT");
	const REPLICAS = token<number>()("REPLICAS");

	const createContext = async (metadata: Omit<RootModule, "module">) =>
		NestFactory.createApplicationContext(
			// The root module matches each version's DynamicModule type, which the suite
			// does not import.
			// oxlint-disable-next-line typescript/no-unsafe-type-assertion
			{ module: AppModule, ...metadata } as RootModule as never,
			{ logger: false, abortOnError: false },
		);

	const loadDbConfig = (port: string) =>
		modules.registerAs(
			"db",
			validated(DbSchema, () => ({ host: "localhost", port })),
		);

	describe("providers", () => {
		it("injects factory dependencies in inject order", async () => {
			const context = await createContext({
				providers: [
					provide(DB_URL, { useValue: "postgres://localhost" }),
					provide(Logger, { useClass: Logger }),
					provide(DB, {
						inject: [DB_URL, Logger, optional(MISSING), optional(Metrics)],
						useFactory: (url, logger, replicas, metrics) => {
							expect(logger).toBeInstanceOf(Logger);
							expect(metrics).toBeUndefined();

							return { url, replicas };
						},
					}),
					provide(PRIMARY_DB, { useExisting: DB }),
				],
			});

			expect(context.get(DB)).toEqual({ url: "postgres://localhost", replicas: undefined });
			expect(context.get(PRIMARY_DB)).toBe(context.get(DB));
			await context.close();
		});

		it("awaits async factories", async () => {
			const context = await createContext({
				providers: [
					provide(DB, { useFactory: async () => ({ url: "async", replicas: 2 }) }),
				],
			});

			expect(context.get(DB)).toEqual({ url: "async", replicas: 2 });
			await context.close();
		});
	});

	describe("InjectToken", () => {
		it("injects constructor parameters", async () => {
			// Called as functions, because the suite does not compile decorators.
			InjectToken(DB)(Repository, undefined, 0);
			InjectToken(PORT)(Repository, undefined, 1);

			const context = await createContext({
				providers: [
					Repository,
					provide(DB, { useValue: { url: "db", replicas: undefined } }),
					provide(PORT, { useValue: 5432 }),
				],
			});

			expect(context.get(Repository)).toEqual({
				db: { url: "db", replicas: undefined },
				port: 5432,
			});
			await context.close();
		});
	});

	describe("factory", () => {
		it("configures a dynamic module from its own imports", async () => {
			const dbConfig = loadDbConfig("5432");
			const { ConfigurableModuleClass, MODULE_OPTIONS_TOKEN } =
				new modules.ConfigurableModuleBuilder().build();

			const context = await createContext({
				imports: [
					ConfigurableModuleClass.registerAsync(
						factory({
							// The module type differs between NestJS versions.
							// oxlint-disable-next-line typescript/no-unsafe-type-assertion
							imports: [ConfigModule.forFeature(dbConfig) as ModuleImport],
							inject: [dbConfig, optional(MISSING)],
							useFactory: ({ host, port }, missing) => {
								expect(missing).toBeUndefined();

								return { url: `${host}:${port}` };
							},
						}),
					),
				],
			});

			expect(context.get(MODULE_OPTIONS_TOKEN, { strict: false })).toEqual({
				url: "localhost:5432",
			});
			await context.close();
		});
	});

	describe("buildModule", () => {
		it("configures a module without factory", async () => {
			const dbConfig = loadDbConfig("5432");
			const { ConfigurableModuleClass, MODULE_OPTIONS_TOKEN } = buildModule(
				// The builder's type differs between NestJS versions.
				// oxlint-disable-next-line typescript/no-unsafe-type-assertion
				new modules.ConfigurableModuleBuilder() as unknown as ModuleBuilder,
			);
			class DbModule extends ConfigurableModuleClass {}

			const context = await createContext({
				imports: [
					DbModule.registerAsync({
						// The module type differs between NestJS versions.
						// oxlint-disable-next-line typescript/no-unsafe-type-assertion
						imports: [ConfigModule.forFeature(dbConfig) as ModuleImport],
						inject: [dbConfig, optional(MISSING)],
						useFactory: ({ host, port }, missing) => {
							expect(missing).toBeUndefined();

							return { url: `${host}:${port}` };
						},
					}),
				],
			});

			expect(context.get(MODULE_OPTIONS_TOKEN, { strict: false })).toEqual({
				url: "localhost:5432",
			});
			await context.close();
		});
	});

	// The first request loads Express, which can take seconds before the disk has cached it.
	describe("validated route parameters", { timeout: 30_000 }, () => {
		@modules.Controller("databases")
		class DatabasesController {
			@modules.Post(":replicas")
			create(
				@ValidParam("replicas", NumberSchema) replicas: number,
				@ValidBody(DbSchema) {
					host,
					port,
				}: { readonly host: string; readonly port: number },
				@ValidQuery("timeout", NumberSchema) timeout: number,
			) {
				return { host, port, replicas, timeout };
			}
		}

		const post = async (path: string, body: object) => {
			const app = await NestFactory.create(
				// oxlint-disable-next-line typescript/no-unsafe-type-assertion
				{ module: AppModule, controllers: [DatabasesController] } as never,
				{ logger: false, abortOnError: false },
			);
			await app.listen(0);
			try {
				const response = await fetch(new URL(path, await app.getUrl()), {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify(body),
				});

				return { status: response.status, body: await response.json() };
			} finally {
				await app.close();
			}
		};

		it("passes the schema output to the handler", async () => {
			await expect(
				post("databases/2?timeout=30", { host: "localhost", port: "5432" }),
			).resolves.toEqual({
				status: 201,
				body: { host: "localhost", port: 5432, replicas: 2, timeout: 30 },
			});
		});

		it("answers an invalid value with the issues", async () => {
			await expect(
				post("databases/2?timeout=30", { host: "localhost", port: "none" }),
			).resolves.toEqual({
				status: 400,
				body: {
					statusCode: 400,
					error: "Bad Request",
					message: ["port: Expected a host and an integer port"],
				},
			});
			await expect(
				post("databases/two?timeout=30", { host: "localhost", port: "5432" }),
			).resolves.toMatchObject({ status: 400, body: { message: ["Expected a number"] } });
		});
	});

	describe("config", () => {
		it("injects a validated namespace and types ConfigService by path", async () => {
			const dbConfig = loadDbConfig("5432");
			const AppConfigService =
				token<
					nestmoreConfig.TypedConfigService<
						nestmoreConfig.ConfigShape<{ db: typeof dbConfig }>
					>
				>()(ConfigService);

			const context = await createContext({
				imports: [
					ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true, load: [dbConfig] }),
				],
				providers: [
					provide(DB_URL, {
						inject: [dbConfig],
						useFactory: ({ host, port }) => `postgres://${host}:${port}`,
					}),
					provide(PORT, {
						inject: [AppConfigService],
						useFactory: (config) => config.getOrThrow("db.port"),
					}),
					provide(REPLICAS, {
						inject: [AppConfigService],
						useFactory: (config) => config.get("db.replicas", 3),
					}),
				],
			});

			expect(context.get(DB_URL)).toBe("postgres://localhost:5432");
			expect(context.get(PORT)).toBe(5432);
			expect(context.get(REPLICAS)).toBe(3);
			await context.close();
		});

		it("resolves a namespace by its key and through a typed token", async () => {
			const dbConfig = loadDbConfig("5432");
			const context = await createContext({
				imports: [
					ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true, load: [dbConfig] }),
				],
				providers: [provide(DB_OPTIONS, { useExisting: dbConfig })],
			});

			expect(context.get(dbConfig.KEY)).toEqual({ host: "localhost", port: 5432 });
			expect(context.get(DB_OPTIONS)).toBe(context.get(dbConfig.KEY));
			await context.close();
		});

		it("replaces a namespace's value", async () => {
			const dbConfig = loadDbConfig("5432");
			const context = await createContext({
				providers: [
					provide(dbConfig, { useValue: { host: "test", port: 1 } }),
					provide(DB_URL, { inject: [dbConfig], useFactory: ({ host }) => host }),
				],
			});

			expect(context.get(DB_URL)).toBe("test");
			await context.close();
		});

		it("fails to start when a namespace is invalid", async () => {
			const dbConfig = loadDbConfig("not a port");

			await expect(
				createContext({
					imports: [
						ConfigModule.forRoot({
							isGlobal: true,
							ignoreEnvFile: true,
							load: [dbConfig],
						}),
					],
					providers: [
						provide(DB_URL, { inject: [dbConfig], useFactory: (db) => db.host }),
					],
				}),
			).rejects.toBeInstanceOf(ConfigValidationError);
		});
	});

	describe("CommonJS entry points", () => {
		it("load the same API", () => {
			expect(keys(modules.requireCommonJs("nestmore"))).toEqual(keys(modules.nestmore));
			expect(keys(modules.requireCommonJs("nestmore/config"))).toEqual(
				keys(modules.nestmoreConfig),
			);
			expect(keys(modules.requireCommonJs("nestmore/http"))).toEqual(
				keys(modules.nestmoreHttp),
			);
		});
	});
};
