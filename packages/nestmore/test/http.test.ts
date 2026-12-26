import "reflect-metadata";

import { attest } from "@ark/attest";
import { BadRequestException } from "@nestjs/common";
import type { PipeTransform } from "@nestjs/common";
import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import { ValidBody, ValidParam, ValidQuery } from "nestmore/http";

const UserSchema = z.object({ name: z.string(), age: z.coerce.number() });
type User = z.output<typeof UserSchema>;

type RouteArgument = {
	readonly data: string | undefined;
	readonly pipes: ReadonlyArray<PipeTransform<unknown, Promise<unknown>>>;
};

/** Reads the arguments NestJS records for a route handler, by parameter index. */
const routeArguments = (controller: object, handler: string) => {
	const metadata: Record<string, RouteArgument & { readonly index: number }> =
		Reflect.getMetadata("__routeArguments__", controller, handler);

	return [0, 1, 2].map((index) =>
		Object.values(metadata).find((argument) => argument.index === index),
	);
};

const transform = async (argument: RouteArgument | undefined, value: unknown) =>
	argument?.pipes[0]?.transform(value, { type: "body" });

class UsersController {
	update(
		@ValidParam("id", z.coerce.number()) id: number,
		@ValidBody(UserSchema) user: User,
		@ValidQuery("notify", z.stringbool().optional()) notify?: boolean,
	) {
		return { id, user, notify };
	}

	mismatched(
		// @ts-expect-error The schema's age is a number.
		@ValidBody(UserSchema) user: { readonly name: string; readonly age: string },
		// @ts-expect-error The parameter does not accept undefined.
		@ValidQuery("page", z.coerce.number().optional()) page: number,
		// @ts-expect-error A number is not a string.
		@ValidParam("id", z.coerce.number()) id: string,
	) {
		return { user, page, id };
	}
}

describe("validated route parameters", () => {
	const [id, body, notify] = routeArguments(UsersController, "update");

	it("selects the property and passes on the schema output", async () => {
		expect([id?.data, body?.data, notify?.data]).toEqual(["id", undefined, "notify"]);
		await expect(transform(id, "7")).resolves.toBe(7);
		await expect(transform(body, { name: "Ada", age: "36" })).resolves.toEqual({
			name: "Ada",
			age: 36,
		});
		await expect(transform(notify, undefined)).resolves.toBeUndefined();
	});

	it("rejects an invalid value with every issue", async () => {
		const error = await transform(body, { age: "old" }).catch((caught: unknown) => caught);

		if (!(error instanceof BadRequestException)) throw error;
		expect(error.getResponse()).toMatchObject({
			statusCode: 400,
			message: [expect.stringMatching(/^name: /), expect.stringMatching(/^age: /)],
		});
		expect(error.cause).toHaveLength(2);
	});
});

describe("type cost", () => {
	it("checks handler parameters", () => {
		attest.instantiations([262, "instantiations"]);

		class Controller {
			update(
				@ValidParam("id", UserSchema.shape.name) id: string,
				@ValidBody(UserSchema) user: User,
			) {
				return { id, user };
			}
		}

		return Controller;
	});
});
