import type { StandardSchemaV1 } from "@standard-schema/spec";

import type { ConfigNamespace, TokenValue, ValueBrand } from "./token.ts";

export class ConfigValidationError extends Error {
	override readonly name = "ConfigValidationError";
	readonly issues: ReadonlyArray<StandardSchemaV1.Issue>;

	constructor(issues: ReadonlyArray<StandardSchemaV1.Issue>) {
		super(`Invalid config:\n${issues.map(formatIssue).join("\n")}`);
		this.issues = issues;
	}
}

const formatIssue = ({ message, path }: StandardSchemaV1.Issue) => {
	const keys = path?.map((segment) =>
		String(typeof segment === "object" ? segment.key : segment),
	);

	return keys === undefined || keys.length === 0
		? `- ${message}`
		: `- ${keys.join(".")}: ${message}`;
};

/**
 * `registerAs` adds `KEY` to the factory it receives and keeps the factory's
 * type, so the key of the namespace carries the type of its value.
 */
export type ValidatedFactory<T> = {
	(): Promise<T>;
	readonly KEY?: ValueBrand<T>;
};

/**
 * Creates a config factory that validates the loaded values with a
 * [Standard Schema](https://standardschema.dev) and resolves to the schema's
 * output. Pass the result to `registerAs`.
 *
 * The factory rejects with a {@link ConfigValidationError} when validation
 * fails, so the application fails to start.
 *
 * @example
 * ```ts
 * export const dbConfig = registerAs(
 *   "db",
 *   validated(DbConfigSchema, () => ({ host: process.env.DB_HOST!, port: process.env.DB_PORT })),
 * );
 * ```
 */
export const validated =
	<S extends StandardSchemaV1>(
		schema: S,
		load: () => StandardSchemaV1.InferInput<S>,
	): ValidatedFactory<StandardSchemaV1.InferOutput<S>> =>
	async () => {
		const result = await schema["~standard"].validate(load());
		if (result.issues !== undefined) throw new ConfigValidationError(result.issues);

		return result.value;
	};

/**
 * The config object that `ConfigService` holds for a set of namespaces.
 *
 * @example
 * ```ts
 * type AppConfig = ConfigShape<{ db: typeof dbConfig; http: typeof httpConfig }>;
 * ```
 */
export type ConfigShape<N extends Record<string, ConfigNamespace>> = {
	readonly [K in keyof N]: TokenValue<N[K]>;
};

type Leaf =
	| string
	| number
	| boolean
	| bigint
	| symbol
	| null
	| undefined
	| Date
	| RegExp
	| ((...args: never) => unknown)
	| ReadonlyArray<unknown>;

type Depth = [never, 0, 1, 2, 3, 4, 5];

/** The dot paths of a config object, up to six levels deep. */
export type ConfigPath<S, D extends number = 6> = [D] extends [never]
	? never
	: S extends Leaf
		? never
		: {
				[K in keyof S & string]: K | `${K}.${ConfigPath<S[K], Depth[D]>}`;
			}[keyof S & string];

type KeyofUnion<T> = T extends unknown ? keyof T : never;

/** Lets a union be indexed by keys that only some members have. */
type PatchUnion<T, K extends PropertyKey = KeyofUnion<T>> = T extends unknown
	? T & { readonly [P in Exclude<K, keyof T>]?: never }
	: never;

type Fields<S> = PatchUnion<NonNullable<S>>;

type UndefinedIfNullish<S> = S extends null | undefined ? undefined : never;

/**
 * The type of the value at a dot path of a config object. It includes
 * `undefined` when a parent is optional, or when only some members of a union
 * have the key.
 */
export type ConfigPathValue<S, P extends string> = P extends keyof Fields<S>
	? Fields<S>[P] | UndefinedIfNullish<S>
	: P extends `${infer H}.${infer R}`
		? H extends keyof Fields<S>
			? ConfigPathValue<Fields<S>[H], R> | UndefinedIfNullish<S>
			: never
		: never;

/**
 * The parts of `ConfigService` from `@nestjs/config` typed by dot path.
 *
 * Give `ConfigService` this type with `token`, and inject that token
 * instead of the class.
 *
 * @example
 * ```ts
 * const AppConfig = token<TypedConfigService<ConfigShape<{ db: typeof dbConfig }>>>()(
 *   ConfigService,
 * );
 * ```
 */
export type TypedConfigService<S> = {
	get<P extends ConfigPath<S>>(
		path: P,
		defaultValue: Exclude<ConfigPathValue<S, P>, undefined>,
	): Exclude<ConfigPathValue<S, P>, undefined>;
	// Last, because ReturnType reads the last overload.
	get<P extends ConfigPath<S>>(path: P): ConfigPathValue<S, P>;
	getOrThrow<P extends ConfigPath<S>>(path: P): NonNullable<ConfigPathValue<S, P>>;
};
