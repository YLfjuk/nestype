import { describe, expect, expectTypeOf, it } from "vite-plus/test";
import { z } from "zod";

import { provide, token } from "nestmore";
import type { TokenValue } from "nestmore";
import { ConfigValidationError, validated } from "nestmore/config";
import type { ConfigPath, ConfigPathValue, ConfigShape, TypedConfigService } from "nestmore/config";

const DbConfigSchema = z.object({
	host: z.string(),
	port: z.coerce.number(),
	pool: z.object({ max: z.number().optional() }).optional(),
});

// Like `registerAs`, adds the parts nestmore reads and keeps the factory's type.
const namespace = <F extends () => unknown>(
	key: string,
	factory: F,
): F & { KEY: string; asProvider: () => object } =>
	Object.assign(factory, { KEY: `CONFIGURATION(${key})`, asProvider: () => ({}) });

describe("validated", () => {
	it("resolves to the schema output", async () => {
		const load = validated(DbConfigSchema, () => ({ host: "localhost", port: "5432" }));

		await expect(load()).resolves.toEqual({ host: "localhost", port: 5432 });
		expectTypeOf(load).returns.resolves.toEqualTypeOf<z.output<typeof DbConfigSchema>>();
	});

	it("rejects with every issue", async () => {
		// @ts-expect-error The schema input requires a string host.
		const load = validated(DbConfigSchema, () => ({ host: 1, port: "five" }));

		const error = await load().catch((caught: unknown) => caught);
		if (!(error instanceof ConfigValidationError)) throw error;
		expect(error.issues).toHaveLength(2);
		expect(error.message).toMatch(/^Invalid config:\n- host: /);
	});
});

const dbConfig = namespace(
	"db",
	validated(DbConfigSchema, () => ({ host: "", port: "" })),
);
type AppConfig = ConfigShape<{ db: typeof dbConfig }>;
declare const config: TypedConfigService<AppConfig>;

describe("config types", () => {
	it("reads a namespace's validated value", () => {
		expectTypeOf<TokenValue<typeof dbConfig>>().toEqualTypeOf<
			z.output<typeof DbConfigSchema>
		>();
	});

	it("carries the value type on the namespace's key", () => {
		const DB_CONFIG = dbConfig.KEY;
		expectTypeOf<TokenValue<typeof DB_CONFIG>>().toEqualTypeOf<
			z.output<typeof DbConfigSchema>
		>();
		expectTypeOf(DB_CONFIG).toExtend<string>();

		const PORT = token<number>()("PORT");
		expect(
			provide(PORT, { inject: [DB_CONFIG], useFactory: ({ port }) => port }),
		).toMatchObject({ inject: ["CONFIGURATION(db)"] });
	});

	it("lists the dot paths of the config", () => {
		expectTypeOf<ConfigPath<AppConfig>>().toEqualTypeOf<
			"db" | "db.host" | "db.port" | "db.pool" | "db.pool.max"
		>();
	});

	it("types values by dot path", () => {
		expectTypeOf<ReturnType<typeof config.get<"db.port">>>().toEqualTypeOf<number>();
		expectTypeOf<ReturnType<typeof config.get<"db.pool.max">>>().toEqualTypeOf<
			number | undefined
		>();
		expectTypeOf<ReturnType<typeof config.getOrThrow<"db.pool">>>().toEqualTypeOf<{
			max?: number | undefined;
		}>();
		expectTypeOf(() => config.get("db.pool.max", 10)).returns.toEqualTypeOf<number>();
		expectTypeOf((path: "db.port" | "db.host") => config.get(path, "")).returns.toEqualTypeOf<
			string | number
		>();
		// @ts-expect-error The default must have the value's type.
		expectTypeOf(() => config.get("db.pool.max", "10")).toBeFunction();
		expectTypeOf<"db.user">().not.toExtend<ConfigPath<AppConfig>>();
	});

	it("types keys that only some members of a union have", () => {
		type Config = { tls: { mode: "off" } | { mode: "on"; cert: string } };

		expectTypeOf<ConfigPath<Config>>().toEqualTypeOf<"tls" | "tls.mode" | "tls.cert">();
		expectTypeOf<ConfigPathValue<Config, "tls.mode">>().toEqualTypeOf<"off" | "on">();
		expectTypeOf<ConfigPathValue<Config, "tls.cert">>().toEqualTypeOf<string | undefined>();
	});
});
