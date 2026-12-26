import type {
	ClassProvider,
	ExistingProvider,
	FactoryProvider,
	InjectionToken,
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
