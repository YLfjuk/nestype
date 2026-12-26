import { attest } from "@ark/attest";
import { describe, expect, expectTypeOf, it } from "vite-plus/test";

import { optional, token } from "nestmore";
import type { Token, TokenValue } from "nestmore";

type Database = {
	readonly query: (sql: string) => unknown;
};

class Logger {
	readonly name = "logger";
}

const DB = token<Database>()("DB");
const DB_SYMBOL = Symbol("DB");
const DB_BY_SYMBOL = token<Database>()(DB_SYMBOL);

describe("token", () => {
	it("returns the key unchanged", () => {
		expect(DB).toBe("DB");
		expect(DB_BY_SYMBOL).toBe(DB_SYMBOL);
	});

	it("keeps the literal type of the key", () => {
		expectTypeOf(DB).toEqualTypeOf<Token<Database, "DB">>();
		expectTypeOf(DB_BY_SYMBOL).toEqualTypeOf<Token<Database, typeof DB_SYMBOL>>();

		const key: "DB" = DB;
		const symbolKey: typeof DB_SYMBOL = DB_BY_SYMBOL;
		expect([key, symbolKey]).toEqual(["DB", DB_SYMBOL]);
	});

	it("does not accept a plain key or another value type", () => {
		// @ts-expect-error A plain string is not a typed token.
		const plain: Token<Database> = "DB";
		// @ts-expect-error The value types differ.
		const other: Token<number> = DB;
		expect([plain, other]).toEqual(["DB", "DB"]);
	});

	it("can give a class token a different type", () => {
		const LOGGER = token<{ readonly name: string }>()(Logger);

		expect(LOGGER).toBe(Logger);
		expectTypeOf<TokenValue<typeof LOGGER>>().toEqualTypeOf<{ readonly name: string }>();
	});
});

describe("type cost", () => {
	it("types a token", () => {
		attest.instantiations([26, "instantiations"]);

		return token<Date>()("DATE");
	});
});

describe("TokenValue", () => {
	it("reads the value type of each kind of dependency", () => {
		expectTypeOf<TokenValue<typeof DB>>().toEqualTypeOf<Database>();
		expectTypeOf<TokenValue<typeof Logger>>().toEqualTypeOf<Logger>();
		expectTypeOf<TokenValue<"UNTYPED">>().toEqualTypeOf<unknown>();
		expectTypeOf<TokenValue<typeof DB_SYMBOL>>().toEqualTypeOf<unknown>();
	});
});

describe("optional", () => {
	it("builds an optional factory dependency", () => {
		expect(optional(DB)).toEqual({ token: "DB", optional: true });
		expectTypeOf<TokenValue<ReturnType<typeof optional<typeof DB>>>>().toEqualTypeOf<
			Database | undefined
		>();
	});
});
