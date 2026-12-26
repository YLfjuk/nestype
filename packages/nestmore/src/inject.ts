import { Inject } from "@nestjs/common";

import { toInjectionToken } from "./token.ts";
import type { RequiredDependency, TokenValue } from "./token.ts";

type Constructor = abstract new (...args: never) => unknown;

type ParameterAt<C, I extends number> = C extends abstract new (...args: infer P) => unknown
	? P[I]
	: never;

type ParameterMismatch<T> = {
	readonly "The parameter's type does not accept the token's value": T;
};

/** Decorates a constructor parameter whose type must accept `T`. */
export type InjectTokenDecorator<T> = <C extends Constructor, const I extends number>(
	target: C,
	propertyKey: undefined,
	parameterIndex: I & ([T] extends [ParameterAt<C, I>] ? unknown : ParameterMismatch<T>),
) => void;

/**
 * Injects a token's value into a constructor parameter, like `@Inject`, and
 * checks that the parameter's declared type accepts it.
 *
 * It takes a typed token, a class, or a config namespace. A plain string or
 * symbol provides `unknown`, which fits only an `unknown` parameter.
 *
 * @example
 * ```ts
 * class UsersRepository {
 *   constructor(@InjectToken(DB) private readonly db: Database) {}
 * }
 * ```
 */
export const InjectToken = <const D extends RequiredDependency>(
	dependency: D,
): InjectTokenDecorator<TokenValue<D>> => Inject(toInjectionToken(dependency));
