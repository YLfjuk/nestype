import { attest } from "@ark/attest";
import { Inject, Injectable, Optional } from "@nestjs/common";
import { describe, expect, it } from "vite-plus/test";

import { InjectToken, token } from "nestmore";

type Database = {
	readonly url: string;
};

class Logger {
	readonly name: string = "logger";
}

const DB = token<Database>()("DB");
const PORT = token<number>()(Symbol("PORT"));

// The parts of a `registerAs` result that nestmore reads.
const dbConfig = Object.assign(async () => ({ host: "localhost" }), {
	KEY: "CONFIGURATION(db)",
	asProvider: () => ({}),
});

const metadata = (target: object): ReadonlyArray<unknown> =>
	["self:paramtypes", "optional:paramtypes"].map((key) => Reflect.getMetadata(key, target));

describe("InjectToken", () => {
	it("records the same metadata as Inject", () => {
		@Injectable()
		class Typed {
			constructor(
				@InjectToken(DB) _db: Database,
				@InjectToken(Logger) _logger: Logger,
				@InjectToken(dbConfig) _config: { readonly host: string },
				@Optional() @InjectToken(PORT) _port?: number,
			) {}
		}
		@Injectable()
		class Native {
			constructor(
				@Inject(DB) _db: Database,
				@Inject(Logger) _logger: Logger,
				@Inject(dbConfig.KEY) _config: { readonly host: string },
				@Optional() @Inject(PORT) _port?: number,
			) {}
		}

		expect(metadata(Typed)).toEqual(metadata(Native));
		expect(metadata(Typed)).not.toContain(undefined);
	});

	it("rejects a parameter type that does not accept the value", () => {
		@Injectable()
		class Mismatched {
			constructor(
				// @ts-expect-error A Database is not a number.
				@InjectToken(DB) _db: number,
				@InjectToken(PORT) _port: number,
				// @ts-expect-error A number is not a string.
				@InjectToken(PORT) _text: string,
				// @ts-expect-error The config's host is a string.
				@InjectToken(dbConfig) _config: { readonly host: number },
				// @ts-expect-error A plain string provides unknown.
				@InjectToken("PLAIN") _plain: string,
				@InjectToken("PLAIN") _unknown: unknown,
			) {}
		}

		expect(Mismatched).toHaveLength(6);
	});
});

describe("type cost", () => {
	it("checks constructor parameters", () => {
		attest.instantiations([280, "instantiations"]);

		class Repository {
			readonly dependencies: ReadonlyArray<unknown>;

			constructor(
				@InjectToken(DB) db: Database,
				@InjectToken(PORT) port: number,
				@InjectToken(Logger) logger: Logger,
			) {
				this.dependencies = [db, port, logger];
			}
		}

		return Repository;
	});
});
