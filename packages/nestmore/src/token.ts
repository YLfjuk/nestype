import type { InjectionToken, OptionalFactoryDependency } from "@nestjs/common";

/** Exists only at the type level. No runtime value has this property. */
export type ValueBrand<T> = { readonly "~nestmore.value": T };

/**
 * An injection token that carries the type of the value it provides. At runtime
 * it is the key `K` itself: the same string, symbol, or class.
 */
export type Token<T, K extends InjectionToken = InjectionToken> = K & ValueBrand<T>;

/**
 * A config namespace created by `registerAs` from `@nestjs/config`.
 *
 * Only the parts nestmore reads are declared, so any `@nestjs/config` version
 * that NestJS 10, 11, or 12 supports fits.
 */
export type ConfigNamespace<T = unknown> = {
	(): T | Promise<T>;
	readonly KEY: string | symbol;
	readonly asProvider: () => unknown;
};

/** Built by {@link optional}. */
export type Optional<D extends RequiredDependency> = OptionalFactoryDependency & {
	readonly optional: true;
	readonly "~nestmore.optional": D;
};

export type RequiredDependency = InjectionToken | ConfigNamespace;

/** An entry of a factory provider's `inject` list. */
export type Dependency = RequiredDependency | Optional<RequiredDependency>;

/**
 * The type of the value a dependency provides.
 *
 * - A {@link Token} provides its value type.
 * - A {@link ConfigNamespace} provides its config object.
 * - A class provides its instance type.
 * - An {@link Optional} dependency provides its value type or `undefined`.
 * - A plain string or symbol provides `unknown`.
 */
export type TokenValue<D> =
	D extends ValueBrand<infer T>
		? T
		: D extends abstract new (...args: never) => infer I
			? I
			: D extends ConfigNamespace
				? Awaited<ReturnType<D>>
				: D extends Optional<infer R>
					? TokenValue<R> | undefined
					: unknown;

export type TokenValues<I extends ReadonlyArray<unknown>> = {
	-readonly [N in keyof I]: TokenValue<I[N]>;
};

/**
 * Gives a key the type of the value it provides.
 *
 * The first call takes the value type, and the second takes the key and keeps
 * its literal type.
 *
 * @example
 * ```ts
 * const DB_URL = token<string>()("DB_URL");
 * // typeof DB_URL is "DB_URL" & Token<string>
 * ```
 */
export const token =
	<T>() =>
	<const K extends InjectionToken>(key: K): Token<T, K> =>
		// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The brand exists only at the type level.
		key as Token<T, K>;

/**
 * NestJS injects `undefined` when no provider is registered for the dependency.
 */
export const optional = <const D extends RequiredDependency>(dependency: D): Optional<D> =>
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The brand exists only at the type level.
	({ token: toInjectionToken(dependency), optional: true }) as Optional<D>;

const isConfigNamespace = (dependency: unknown): dependency is ConfigNamespace =>
	typeof dependency === "function" &&
	"KEY" in dependency &&
	"asProvider" in dependency &&
	typeof dependency.asProvider === "function";

/** @internal Converts a config namespace to its key, and keeps any other token. */
export const toInjectionToken = (dependency: RequiredDependency): InjectionToken =>
	isConfigNamespace(dependency) ? dependency.KEY : dependency;

/** @internal */
export const toFactoryDependency = (
	dependency: Dependency | OptionalFactoryDependency,
): InjectionToken | OptionalFactoryDependency =>
	typeof dependency === "object" ? dependency : toInjectionToken(dependency);
