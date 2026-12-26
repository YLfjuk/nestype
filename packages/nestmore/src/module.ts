import type {
	ConfigurableModuleAsyncOptions,
	ConfigurableModuleBuilder,
	ConfigurableModuleHost,
	DynamicModule,
	OptionalFactoryDependency,
} from "@nestjs/common";

import { toFactoryDependency } from "./token.ts";
import type { Dependency, Token, TokenValues } from "./token.ts";

/** It includes NestJS's own optional dependencies, so options written without nestmore fit. */
export type ModuleDependencies = Array<Dependency | OptionalFactoryDependency>;

/** A list without a known order, such as the result of `factory`, cannot be checked by position. */
type FactoryArguments<I extends ModuleDependencies> = number extends I["length"]
	? // oxlint-disable-next-line typescript/no-explicit-any -- NestJS declares `any` here.
		Array<any>
	: TokenValues<I>;

export type AsyncModuleOptions<
	O,
	FactoryMethod extends string,
	I extends ModuleDependencies,
> = Omit<ConfigurableModuleAsyncOptions<O, FactoryMethod>, "inject" | "useFactory"> & {
	/** The dependencies NestJS passes to `useFactory`, in order. */
	inject?: [...I];
	useFactory?: (...dependencies: FactoryArguments<I>) => O | Promise<O>;
};

// A method, so a subclass can override it with NestJS's own option type.
type AsyncMethod<O, FactoryMethod extends string, Extras> = {
	method<I extends ModuleDependencies = []>(
		options: AsyncModuleOptions<O, FactoryMethod, I> & Partial<Extras>,
	): DynamicModule;
}["method"];

export type TypedModuleClass<
	O,
	Method extends string,
	FactoryMethod extends string,
	Extras,
> = (new () => object) &
	Record<Method, (options: O & Partial<Extras>) => DynamicModule> &
	Record<`${Method}Async`, AsyncMethod<O, FactoryMethod, Extras>>;

export type TypedModuleHost<O, Method extends string, FactoryMethod extends string, Extras> = Pick<
	ConfigurableModuleHost<O, Method, FactoryMethod, Extras>,
	"ASYNC_OPTIONS_TYPE" | "OPTIONS_TYPE"
> & {
	readonly ConfigurableModuleClass: TypedModuleClass<O, Method, FactoryMethod, Extras>;
	readonly MODULE_OPTIONS_TOKEN: Token<O, string | symbol>;
};

/**
 * Builds a configurable module whose async method, such as `forRootAsync`, takes
 * the factory's parameter types from `inject`. Its options token carries the type
 * of the options.
 *
 * Call it in place of the builder's `build` method. For a module you did not
 * write, use `factory`.
 *
 * @example
 * ```ts
 * const { ConfigurableModuleClass, MODULE_OPTIONS_TOKEN } = buildModule(
 *   new ConfigurableModuleBuilder<DbOptions>().setClassMethodName("forRoot"),
 * );
 *
 * @Module({})
 * class DbModule extends ConfigurableModuleClass {}
 *
 * DbModule.forRootAsync({
 *   inject: [dbConfig],
 *   useFactory: ({ host, port }) => ({ url: `${host}:${port}` }),
 * });
 * ```
 */
export function buildModule<O, Method extends string, FactoryMethod extends string, Extras>(
	builder: ConfigurableModuleBuilder<O, Method, FactoryMethod, Extras>,
): TypedModuleHost<O, Method, FactoryMethod, Extras>;
export function buildModule(builder: ConfigurableModuleBuilder<unknown, string, string>) {
	const host = builder.build();
	// Read after `build`, which sets the default name.
	const asyncMethod = `${builder["staticMethodKey"]}Async` as const;

	class TypedModule extends host.ConfigurableModuleClass {
		static [asyncMethod](options: AsyncModuleOptions<unknown, string, ModuleDependencies>) {
			return super[asyncMethod]!({
				...options,
				inject: (options.inject ?? []).map(toFactoryDependency),
			});
		}
	}

	return { ...host, ConfigurableModuleClass: TypedModule };
}
