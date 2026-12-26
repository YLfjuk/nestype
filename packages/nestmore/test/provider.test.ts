import { attest } from "@ark/attest";
import type {
	ClassProvider,
	ExistingProvider,
	FactoryProvider,
	ModuleMetadata,
	Provider,
	ValueProvider,
} from "@nestjs/common";
import { Module } from "@nestjs/common";
import { describe, expect, expectTypeOf, it } from "vite-plus/test";

import { factory, optional, provide, token } from "nestmore";

type Database = {
	readonly url: string;
};

class Logger {
	readonly name: string = "logger";
}

class Metrics {
	readonly count: number = 0;
}

const DB = token<Database>()("DB");
const DB_URL = token<string>()("DB_URL");
const PRIMARY_DB = token<Database>()(Symbol("PRIMARY_DB"));
const PORT = token<number>()("PORT");

// The parts of a `registerAs` result that nestmore reads.
const dbConfig = Object.assign(async () => ({ url: "postgres://" }), {
	KEY: "CONFIGURATION(db)",
	asProvider: () => ({}),
});

describe("provide", () => {
	it("infers factory parameters from the inject list", () => {
		const provider = provide(DB, {
			inject: [DB_URL, Logger, optional(Metrics)],
			useFactory: (url, logger, metrics) => {
				expectTypeOf(url).toEqualTypeOf<string>();
				expectTypeOf(logger).toEqualTypeOf<Logger>();
				expectTypeOf(metrics).toEqualTypeOf<Metrics | undefined>();

				return { url };
			},
		});

		expect(provider).toEqual({
			provide: "DB",
			inject: ["DB_URL", Logger, { token: Metrics, optional: true }],
			useFactory: provider.useFactory,
		});
		expectTypeOf(provider).toExtend<Provider>();
	});

	// oxlint-disable-next-line vitest/expect-expect -- The @ts-expect-error comments are the assertions.
	it("rejects parameters that do not match the inject order", () => {
		provide(DB, {
			inject: [DB_URL, Logger],
			// @ts-expect-error The parameters are in the wrong order.
			useFactory: (_logger: Logger, url: string) => ({ url }),
		});
	});

	// oxlint-disable-next-line vitest/expect-expect -- The @ts-expect-error comments are the assertions.
	it("checks the factory result against the token type", () => {
		provide(DB, {
			inject: [PORT],
			// @ts-expect-error A number is not a Database.
			useFactory: (port) => port,
		});
		provide(DB, { useFactory: async () => ({ url: "postgres://" }) });
	});

	it("passes scope options through", () => {
		expect(provide(DB, { useFactory: () => ({ url: "" }), durable: true })).toMatchObject({
			provide: "DB",
			durable: true,
		});
	});

	it("builds value, class, and existing providers", () => {
		expect(provide(DB_URL, { useValue: "postgres://" })).toEqual({
			provide: "DB_URL",
			useValue: "postgres://",
		});
		expect(provide(Logger, { useClass: Logger })).toEqual({
			provide: Logger,
			useClass: Logger,
		});
		expect(provide(PRIMARY_DB, { useExisting: DB })).toEqual({
			provide: PRIMARY_DB,
			useExisting: "DB",
		});
	});

	it("uses the key of a config namespace", () => {
		expect(provide(DB, { useExisting: dbConfig })).toEqual({
			provide: "DB",
			useExisting: "CONFIGURATION(db)",
		});

		const override = provide(dbConfig, { useValue: { url: "" } });
		expect(override).toEqual({ provide: "CONFIGURATION(db)", useValue: { url: "" } });
		expectTypeOf(override.provide).toExtend<string>();
	});

	it("returns the matching NestJS provider type", () => {
		expectTypeOf(provide(DB_URL, { useValue: "" })).toExtend<ValueProvider<string>>();
		expectTypeOf(provide(Logger, { useClass: Logger })).toExtend<ClassProvider<Logger>>();
		expectTypeOf(provide(PRIMARY_DB, { useExisting: DB })).toExtend<
			ExistingProvider<Database>
		>();
		expectTypeOf(provide(DB_URL, { inject: [], useFactory: () => "" })).toExtend<
			FactoryProvider<string>
		>();
	});

	// oxlint-disable-next-line vitest/expect-expect -- The @ts-expect-error comments are the assertions.
	it("rejects options of more than one kind of provider", () => {
		// @ts-expect-error A provider has either a value or a factory.
		provide(DB_URL, { useValue: "", useFactory: () => "" });
	});

	// oxlint-disable-next-line vitest/expect-expect -- The @ts-expect-error comments are the assertions.
	it("checks value, class, and existing providers against the token type", () => {
		// @ts-expect-error A number is not a string.
		provide(DB_URL, { useValue: 5432 });
		// @ts-expect-error A Metrics is not a Logger.
		provide(Logger, { useClass: Metrics });
		// @ts-expect-error A number is not a Database.
		provide(DB, { useExisting: PORT });
		// @ts-expect-error The namespace's value is not a string.
		provide(DB_URL, { useExisting: dbConfig });
		// @ts-expect-error A number is not the namespace's value.
		provide(dbConfig, { useValue: 5432 });
	});
});

describe("type cost", () => {
	it("provides a value", () => {
		attest.instantiations([287, "instantiations"]);

		return provide(DB_URL, { useValue: "" });
	});

	it("provides a class", () => {
		attest.instantiations([212, "instantiations"]);

		return provide(Logger, { useClass: Logger });
	});

	it("provides an existing token", () => {
		attest.instantiations([196, "instantiations"]);

		return provide(PRIMARY_DB, { useExisting: DB });
	});

	it("provides a factory's result", () => {
		attest.instantiations([684, "instantiations"]);

		return provide(DB, {
			inject: [DB_URL, Logger, dbConfig, optional(Metrics)],
			useFactory: (url, logger, config, metrics) => ({
				url: [url, logger.name, config.url, metrics?.count].join(""),
			}),
		});
	});

	it("builds async options", () => {
		attest.instantiations([409, "instantiations"]);

		return factory({
			inject: [DB_URL, Logger, dbConfig, optional(Metrics)],
			useFactory: (url, logger, config, metrics) => ({
				url: [url, logger.name, config.url, metrics?.count].join(""),
			}),
		});
	});
});

describe("factory", () => {
	type Options = {
		readonly type: "postgres" | "sqlite";
		readonly url: string;
	};

	@Module({})
	class DbModule {}
	// Like `forRootAsync` of a module built with NestJS.
	const forRootAsync = (options: {
		imports?: ModuleMetadata["imports"];
		// oxlint-disable-next-line typescript/no-explicit-any -- NestJS declares `any` here.
		inject?: Array<any>;
		// oxlint-disable-next-line typescript/no-explicit-any -- NestJS declares `any` here.
		useFactory?: (...args: Array<any>) => Promise<Options> | Options;
	}) => options;

	it("infers factory parameters and converts the inject list", () => {
		const options = forRootAsync(
			factory({
				imports: [DbModule],
				inject: [dbConfig, Logger, optional(Metrics)],
				useFactory: (config, logger, metrics) => {
					expectTypeOf(config).toEqualTypeOf<{ url: string }>();
					expectTypeOf(logger).toEqualTypeOf<Logger>();
					expectTypeOf(metrics).toEqualTypeOf<Metrics | undefined>();

					return { type: "postgres", url: config.url };
				},
			}),
		);

		expect(options).toMatchObject({
			imports: [DbModule],
			inject: ["CONFIGURATION(db)", Logger, { token: Metrics, optional: true }],
		});
	});

	it("does not need dependencies", () => {
		expect(factory({ useFactory: () => 1 })).toMatchObject({ inject: [] });
		forRootAsync(factory({ useFactory: async () => ({ type: "sqlite", url: "" }) }));
	});

	// oxlint-disable-next-line vitest/expect-expect -- The @ts-expect-error comments are the assertions.
	it("rejects wrong parameters and results", () => {
		// @ts-expect-error The namespace's value is not a number.
		factory({ inject: [dbConfig], useFactory: (config: number) => config });
		// @ts-expect-error The module's url option is a string.
		forRootAsync(factory({ inject: [PORT], useFactory: (url) => ({ type: "sqlite", url }) }));
	});
});
