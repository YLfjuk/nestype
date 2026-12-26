import { BadRequestException, Body, Param, Query } from "@nestjs/common";
import type { PipeTransform } from "@nestjs/common";
import type { StandardSchemaV1 } from "@standard-schema/spec";

import { formatIssue } from "./issue.ts";
import type { CheckParameter } from "./parameter.ts";

type HandlerParameter<T, K, I extends number> = K extends keyof T
	? T[K] extends (...args: infer P) => unknown
		? P[I]
		: never
	: never;

/** Decorates a parameter of a public route handler whose type must accept `V`. */
export type ValidParameterDecorator<V> = <
	T extends object,
	const K extends string | symbol,
	const I extends number,
>(
	target: T,
	propertyKey: K,
	parameterIndex: I & CheckParameter<V, HandlerParameter<T, K, I>>,
) => void;

const toValue = <T>(result: StandardSchemaV1.Result<T>): T => {
	if (result.issues !== undefined) {
		throw new BadRequestException(result.issues.map(formatIssue), {
			cause: result.issues,
			// NestJS 10 and 11 leave `error` out of the response without it.
			description: "Bad Request",
		});
	}

	return result.value;
};

const schemaPipe = (schema: StandardSchemaV1): PipeTransform => ({
	transform: (value: unknown) => {
		const result = schema["~standard"].validate(value);

		// Most schemas validate synchronously, and a promise would only delay the request.
		return "then" in result ? result.then(toValue) : toValue(result);
	},
});

type ParameterDecoratorFactory = (
	...args: [pipe: PipeTransform] | [property: string, pipe: PipeTransform]
) => ParameterDecorator;

const withSchema =
	(decorator: ParameterDecoratorFactory) =>
	<S extends StandardSchemaV1>(
		...args: [schema: S] | [property: string, schema: S]
	): ValidParameterDecorator<StandardSchemaV1.InferOutput<S>> =>
		args.length === 1
			? decorator(schemaPipe(args[0]))
			: decorator(args[0], schemaPipe(args[1]));

/**
 * Injects the request body, or one of its properties, like `@Body`. Validates it
 * with a [Standard Schema](https://standardschema.dev), passes the schema's
 * output to the handler, and checks that the parameter's declared type accepts
 * it.
 *
 * An invalid value is answered with `400 Bad Request` and the list of issues.
 *
 * @example
 * ```ts
 * @Post()
 * create(@ValidBody(CreateUserSchema) user: CreateUser) {}
 * ```
 */
export const ValidBody = withSchema(Body);

/**
 * Injects the query parameters, or one of them, like `@Query`. Validates and
 * checks them in the same way as {@link ValidBody}.
 *
 * @example
 * ```ts
 * @Get()
 * list(@ValidQuery("page", z.coerce.number().default(1)) page: number) {}
 * ```
 */
export const ValidQuery = withSchema(Query);

/**
 * Injects the route parameters, or one of them, like `@Param`. Validates and
 * checks them in the same way as {@link ValidBody}.
 *
 * @example
 * ```ts
 * @Get(":id")
 * find(@ValidParam("id", z.coerce.number()) id: number) {}
 * ```
 */
export const ValidParam = withSchema(Param);
