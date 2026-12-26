import type {
	ClassProvider,
	ExistingProvider,
	FactoryProvider,
	InjectionToken,
	ModuleMetadata,
	OptionalFactoryDependency,
	Scope,
	Type,
	ValueProvider,
} from "@nestjs/common";

import { toFactoryDependency, toInjectionToken } from "./token.ts";
import type { ConfigNamespace, Dependency, TokenValue, TokenValues, ValueBrand } from "./token.ts";

export type ProviderScope = {
	readonly scope?: Scope;
	readonly durable?: boolean;
};

export type FactorySpec<T, I extends ReadonlyArray<Dependency>> = {
	/** The dependencies NestJS passes to `useFactory`, in order. */
	readonly inject?: I;
	readonly useFactory: (...dependencies: TokenValues<I>) => T | Promise<T>;
} & ProviderScope;

export type ValueSpec<T> = {
	readonly useValue: T;
};

export type ClassSpec<T> = {
	readonly useClass: Type<T>;
} & ProviderScope;

export type ExistingSpec<T, E extends InjectionToken> = {
	readonly useExisting: E & (TokenValue<E> extends T ? unknown : ValueBrand<T>);
};

/** The options {@link factory} takes. */
export interface FactoryOptions<R, I extends ReadonlyArray<Dependency>> {
	/** The modules that provide the dependencies. */
	readonly imports?: NonNullable<ModuleMetadata["imports"]>;
	/** The dependencies NestJS passes to `useFactory`, in order. */
	readonly inject?: I;
	readonly useFactory: (...dependencies: TokenValues<I>) => R;
}

/** The async options {@link factory} builds, in the form NestJS modules take. */
export interface AsyncFactoryOptions<R, I extends ReadonlyArray<Dependency>> {
	imports?: NonNullable<ModuleMetadata["imports"]>;
	inject: Array<InjectionToken | OptionalFactoryDependency>;
	useFactory: (...dependencies: TokenValues<I>) => R;
}

type SpecKey =
	| "useFactory"
	| "useValue"
	| "useClass"
	| "useExisting"
	| "inject"
	| keyof ProviderScope;

/** Forbids the options of the other kinds of provider. */
type Only<S> = S & { readonly [P in Exclude<SpecKey, keyof S>]?: never };

export type ProviderSpec<
	T,
	I extends ReadonlyArray<Dependency>,
	E extends InjectionToken = InjectionToken,
> = Only<FactorySpec<T, I>> | Only<ValueSpec<T>> | Only<ClassSpec<T>> | Only<ExistingSpec<T, E>>;

/** `N` is a union of option names, so each branch looks for the one that identifies its kind. */
type ProviderOf<T, N> = "useFactory" extends N
	? FactoryProvider<T>
	: "useClass" extends N
		? ClassProvider<T>
		: "useExisting" extends N
			? ExistingProvider<T>
			: ValueProvider<T>;

type KeyOf<K> = K extends ConfigNamespace ? K["KEY"] : K;

/**
 * Builds a provider for a token and checks the value it supplies against the
 * token's type.
 *
 * The result is an ordinary NestJS provider, so it can be listed in a module's
 * `providers` next to providers written by hand.
 *
 * @example
 * ```ts
 * const DB = token<Database>()("DB");
 *
 * const dbProvider = provide(DB, {
 *   inject: [DB_URL, Logger, optional(Metrics)],
 *   useFactory: (url, logger, metrics) => connect(url, { logger, metrics }),
 * });
 * ```
 */
export function provide<
	const K extends InjectionToken,
	// The names of the given options. They select the return type, and one signature
	// for every kind of provider keeps type errors specific.
	const N extends SpecKey,
	const I extends ReadonlyArray<Dependency> = readonly [],
	const E extends InjectionToken = InjectionToken,
>(
	token: K,
	spec: ProviderSpec<TokenValue<K>, I, E> & { readonly [P in N]?: unknown },
): ProviderOf<TokenValue<K>, N> & { readonly provide: KeyOf<K> };
export function provide(
	token: InjectionToken,
	spec: ProviderSpec<unknown, ReadonlyArray<Dependency>>,
) {
	const key = toInjectionToken(token);

	if (spec.inject !== undefined) {
		return { ...spec, provide: key, inject: spec.inject.map(toFactoryDependency) };
	}

	if (spec.useExisting !== undefined) {
		return { ...spec, provide: key, useExisting: toInjectionToken(spec.useExisting) };
	}

	return { ...spec, provide: key };
}

/**
 * Builds the options of a dynamic module's async method, such as `forRootAsync`
 * or `registerAsync`. The factory's parameter types come from `inject`, and the
 * module checks the factory's result.
 *
 * Use {@link provide} for a provider with a token of its own.
 *
 * @example
 * ```ts
 * DbModule.forRootAsync(
 *   factory({
 *     inject: [dbConfig, Logger],
 *     useFactory: ({ host, port }, logger) => ({ host, port, logger }),
 *   }),
 * );
 * ```
 */
export const factory = <R, const I extends ReadonlyArray<Dependency> = readonly []>(
	options: FactoryOptions<R, I>,
): AsyncFactoryOptions<R, I> => ({
	...options,
	inject: (options.inject ?? []).map(toFactoryDependency),
});
