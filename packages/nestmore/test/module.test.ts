import { attest } from "@ark/attest";
import { ConfigurableModuleBuilder } from "@nestjs/common";
import type { DynamicModule } from "@nestjs/common";
import { describe, expect, expectTypeOf, it } from "vite-plus/test";

import { buildModule, factory, optional, token } from "nestmore";
import type { TokenValue } from "nestmore";

type DbOptions = {
	readonly driver: "postgres" | "sqlite";
	readonly url: string;
};

class Logger {
	readonly name: string = "logger";
}

const DB_URL = token<string>()("DB_URL");
const PORT = token<number>()(Symbol("PORT"));

// The parts of a `registerAs` result that nestmore reads.
const dbConfig = Object.assign(async () => ({ url: "postgres://" }), {
	KEY: "CONFIGURATION(db)",
	asProvider: () => ({}),
});

const { ConfigurableModuleClass, MODULE_OPTIONS_TOKEN, ASYNC_OPTIONS_TYPE } = buildModule(
	new ConfigurableModuleBuilder<DbOptions>({ optionsInjectionToken: "DB_OPTIONS" })
		.setClassMethodName("forRoot")
		.setExtras({ isGlobal: false }, (definition, { isGlobal }) => ({
			...definition,
			global: isGlobal,
		})),
);

class DbModule extends ConfigurableModuleClass {}

describe("buildModule", () => {
	it("infers factory parameters and converts the inject list", () => {
		const definition = DbModule.forRootAsync({
			isGlobal: true,
			inject: [dbConfig, Logger, optional(PORT)],
			useFactory: (config, logger, port) => {
				expectTypeOf(config).toEqualTypeOf<{ url: string }>();
				expectTypeOf(logger).toEqualTypeOf<Logger>();
				expectTypeOf(port).toEqualTypeOf<number | undefined>();

				return { driver: "postgres", url: config.url };
			},
		});

		expect(definition).toMatchObject({
			module: DbModule,
			global: true,
			providers: [
				{
					provide: "DB_OPTIONS",
					inject: ["CONFIGURATION(db)", Logger, { token: PORT, optional: true }],
				},
			],
		});
	});

	it("types the options token", () => {
		expect(MODULE_OPTIONS_TOKEN).toBe("DB_OPTIONS");
		expectTypeOf<TokenValue<typeof MODULE_OPTIONS_TOKEN>>().toEqualTypeOf<DbOptions>();
	});

	it("keeps the synchronous method", () => {
		expect(DbModule.forRoot({ driver: "sqlite", url: "", isGlobal: true })).toMatchObject({
			module: DbModule,
			global: true,
			providers: [{ provide: "DB_OPTIONS", useValue: { driver: "sqlite", url: "" } }],
		});
	});

	it("uses the builder's default method name", () => {
		const host = buildModule(new ConfigurableModuleBuilder<DbOptions>());
		class CacheModule extends host.ConfigurableModuleClass {}

		expect(
			CacheModule.registerAsync({
				inject: [dbConfig],
				useFactory: async ({ url }) => ({ driver: "sqlite", url }),
			}).providers,
		).toMatchObject([{ inject: ["CONFIGURATION(db)"] }]);
	});

	it("accepts the options NestJS accepts", () => {
		class DbOptionsFactory {
			create(): DbOptions {
				return { driver: "sqlite", url: "" };
			}
		}

		expect(DbModule.forRootAsync({ useClass: DbOptionsFactory }).providers).toMatchObject([
			{ inject: [DbOptionsFactory] },
			{ provide: DbOptionsFactory, useClass: DbOptionsFactory },
		]);
		expect(
			DbModule.forRootAsync({
				inject: [{ token: "DB_URL", optional: true }],
				useFactory: (url) => ({ driver: "sqlite", url: String(url) }),
			}).providers,
		).toMatchObject([{ inject: [{ token: "DB_URL", optional: true }] }]);
		expect(
			DbModule.forRootAsync(
				factory({
					inject: [dbConfig],
					useFactory: ({ url }) => ({ driver: "sqlite", url }),
				}),
			).providers,
		).toMatchObject([{ inject: ["CONFIGURATION(db)"] }]);
	});

	it("lets a subclass override the async method", () => {
		class NamedDbModule extends ConfigurableModuleClass {
			static override forRootAsync(options: typeof ASYNC_OPTIONS_TYPE): DynamicModule {
				return { ...super.forRootAsync(options), exports: [MODULE_OPTIONS_TOKEN] };
			}
		}

		expect(
			NamedDbModule.forRootAsync({ useFactory: () => ({ driver: "sqlite", url: "" }) }),
		).toMatchObject({ module: NamedDbModule, exports: ["DB_OPTIONS"] });
	});

	// oxlint-disable-next-line vitest/expect-expect -- The @ts-expect-error comments are the assertions.
	it("rejects wrong parameters, results, and options", () => {
		DbModule.forRootAsync({
			inject: [DB_URL, Logger],
			// @ts-expect-error The parameters are in the wrong order.
			useFactory: (_logger: Logger, url: string) => ({ driver: "sqlite", url }),
		});
		// @ts-expect-error The module's url option is a string.
		DbModule.forRootAsync({ inject: [PORT], useFactory: (url) => ({ driver: "sqlite", url }) });
		// @ts-expect-error The module has no such option.
		DbModule.forRootAsync({ isGlobl: true, useFactory: () => ({ driver: "sqlite", url: "" }) });
	});
});

describe("type cost", () => {
	it("configures a module asynchronously", () => {
		attest.instantiations([439, "instantiations"]);

		return DbModule.forRootAsync({
			inject: [DB_URL, Logger, dbConfig, optional(PORT)],
			useFactory: (url, logger, config, port) => ({
				driver: "sqlite",
				url: [url, logger.name, config.url, port].join(""),
			}),
		});
	});
});
