import "reflect-metadata";

import { HttpException } from "@nestjs/common";
import type { PipeTransform } from "@nestjs/common";
import type { StandardSchemaV1 } from "@standard-schema/spec";
import { differs, oracleProperty, pass } from "@tanstack/oracles";
import * as fc from "fast-check";

import { ValidBody } from "nestmore/http";

/** How a schema hands over its result. A foreign promise is not an instance of `Promise`. */
type Delivery = "value" | "promise" | "foreign promise";

type Issue = {
	readonly message: string;
	readonly path: ReadonlyArray<{
		readonly key: string | number;
		readonly wrapped: boolean;
	}> | null;
};

type History = {
	readonly delivery: Delivery;
	readonly fails: boolean;
	readonly output: string | number | boolean | null;
	/** An empty list is invalid too: only the absence of `issues` means success. */
	readonly issues: ReadonlyArray<Issue> | null;
};

const toResult = ({ output, issues }: History): StandardSchemaV1.Result<unknown> =>
	issues === null
		? { value: output }
		: {
				issues: issues.map(({ message, path }) => ({
					message,
					...(path && {
						path: path.map(({ key, wrapped }) => (wrapped ? { key } : key)),
					}),
				})),
			};

const deliver = <T>(delivery: Delivery, settle: () => T): T | Promise<T> => {
	if (delivery === "value") return settle();
	const promise = Promise.resolve().then(settle);
	if (delivery === "promise") return promise;

	// oxlint-disable-next-line typescript/no-unsafe-type-assertion, unicorn/no-thenable -- A promise of another realm or library.
	return { then: promise.then.bind(promise) } as Promise<T>;
};

const pipeFor = (history: History): PipeTransform => {
	const schema: StandardSchemaV1 = {
		"~standard": {
			version: 1,
			vendor: "oracle",
			validate: () =>
				deliver(history.delivery, () => {
					if (history.fails) throw new Error("The schema failed");

					return toResult(history);
				}),
		},
	};
	class Controller {
		handle(body: unknown) {
			return body;
		}
	}
	// A call, because the gap check cannot parse decorators on parameters.
	ValidBody(schema)(Controller.prototype, "handle", 0);
	const metadata: Record<string, { pipes: [PipeTransform] }> = Reflect.getMetadata(
		"__routeArguments__",
		Controller,
		"handle",
	);
	const [argument] = Object.values(metadata);
	if (argument === undefined) throw new Error("NestJS recorded no argument");

	return argument.pipes[0];
};

const describeError = (error: unknown) =>
	error instanceof HttpException
		? { response: error.getResponse(), cause: error.cause }
		: String(error);

const expectedOutcome = (history: History) => {
	if (history.fails) return { error: "Error: The schema failed" };
	const { issues } = history;
	if (issues === null) return { value: history.output };

	return {
		error: {
			response: {
				statusCode: 400,
				error: "Bad Request",
				message: issues.map(({ message, path }) => {
					const [first, ...rest] = path ?? [];
					if (first === undefined) return message;

					return `${rest.reduce((prefix, { key }) => `${prefix}.${key}`, `${first.key}`)}: ${message}`;
				}),
			},
			cause: toResult(history).issues,
		},
	};
};

const outcomes = {
	valid: { fails: false, issues: null },
	invalid: {
		fails: false,
		issues: [
			{ message: "Required", path: [] },
			{ message: "No path", path: null },
			{
				message: "Too short",
				path: [
					{ key: "users", wrapped: true },
					{ key: 0, wrapped: false },
				],
			},
		],
	},
	failed: { fails: true },
} satisfies Record<string, Partial<History>>;

const constructed = (delivery: Delivery, outcome: keyof typeof outcomes) => ({
	name: `${delivery}, ${outcome}`,
	enters: [`${delivery}: ${outcome}`],
	build: (base: History): History => ({ ...base, ...outcomes[outcome], delivery }),
});

oracleProperty({
	id: "validated-parameter-outcome",
	law: {
		statement:
			"A validated parameter is the schema's output. An invalid value is answered with 400 and a message for each issue, and a failing schema's error passes through. The result is a promise only when the schema returns one.",
		authority: "notes/requirements.md, Request validation; notes/decisions.md, Performance",
		limits: "Judges the pipe, not NestJS's routing. The compat suite sends real requests.",
	},
	owns: ["src/http.ts#toValue", "src/http.ts#schemaPipe", "src/issue.ts"],
	histories: {
		arbitrary: fc.record<History>({
			delivery: fc.constantFrom("value", "promise", "foreign promise"),
			fails: fc.boolean(),
			output: fc.oneof(fc.string(), fc.integer(), fc.boolean(), fc.constant(null)),
			issues: fc.option(
				fc.array(
					fc.record({
						message: fc.string(),
						path: fc.option(
							fc.array(
								fc.record({
									key: fc.oneof(fc.string(), fc.nat()),
									wrapped: fc.boolean(),
								}),
								{ maxLength: 3 },
							),
						),
					}),
					{ maxLength: 3 },
				),
			),
		}),
		states: [
			"foreign promise: valid",
			"foreign promise: invalid",
			"value: valid",
			"value: invalid",
			"promise: failed",
			"value: failed",
		],
		runs: 100,
		fixedSeeds: [1],
		constructed: [
			constructed("value", "valid"),
			constructed("value", "invalid"),
			constructed("value", "failed"),
			constructed("promise", "failed"),
			constructed("foreign promise", "valid"),
			constructed("foreign promise", "invalid"),
		],
		measured: ["promise: valid", "promise: invalid", "foreign promise: failed"],
	},
	model: (history) => ({
		promise: history.delivery !== "value",
		outcome: expectedOutcome(history),
	}),
	driver: async (history, observe) => {
		const pipe = pipeFor(history);
		observe(
			"reach",
			`${history.delivery}: ${history.fails ? "failed" : history.issues === null ? "valid" : "invalid"}`,
		);
		let result: unknown;
		try {
			result = pipe.transform("input", { type: "body" });
			observe("promise", typeof result === "object" && result !== null && "then" in result);
			observe("outcome", { value: await result });
		} catch (error) {
			if (result === undefined) observe("promise", false);
			observe("outcome", { error: describeError(error) });
		}
	},
	check: (_history, observations, expected) => {
		const seen = (checkpoint: string) =>
			observations.find((observation) => observation.checkpoint === checkpoint)?.value;

		return (
			differs("outcome", "outcome", seen("outcome"), expected.outcome) ??
			differs("promise", "timing", seen("promise"), expected.promise) ??
			pass
		);
	},
	calibrations: [
		{
			name: "an unvalidated undefined reaches the handler",
			law: "outcome",
			history: { constructed: "foreign promise, invalid" },
			corrupt: (trace) =>
				trace.map((entry) =>
					entry.checkpoint === "outcome"
						? { ...entry, value: { value: undefined } }
						: entry,
				),
		},
		{
			name: "a synchronous schema makes a promise",
			law: "timing",
			history: { constructed: "value, valid" },
			corrupt: (trace) =>
				trace.map((entry) =>
					entry.checkpoint === "promise" ? { ...entry, value: true } : entry,
				),
		},
	],
});
