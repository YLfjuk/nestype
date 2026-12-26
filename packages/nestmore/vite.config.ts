import { defaultClientConditions, defaultServerConditions, defineConfig } from "vite-plus";

import baseTsConfig from "../../tsconfig.base.json" with { type: "json" };

const {
	compilerOptions: {
		customConditions,
		customConditions: [devExports],
	},
} = baseTsConfig;

const entry = {
	index: "src/index.ts",
	config: "src/config.ts",
	http: "src/http.ts",
};

const subpaths = Object.keys(entry).filter((name) => name !== "index");

export default defineConfig({
	resolve: {
		conditions: [...customConditions, ...defaultClientConditions],
	},
	// Top-level resolve.conditions does not reach the Vitest server environment. Without
	// this, tests resolve dist instead of the development source condition.
	ssr: {
		resolve: {
			conditions: [...customConditions, ...defaultServerConditions],
		},
	},
	pack: {
		entry,
		// NestJS 10 and 11 applications are CommonJS; NestJS 12 is ESM-only.
		format: ["esm", "cjs"],
		platform: "neutral",
		dts: true,
		sourcemap: true,
		exports: {
			devExports,
			// The NestJS 10 template's module resolution ignores `exports`, so it finds the
			// types of a subpath through `typesVersions`. The bundler writes `pkg` back to
			// package.json after this callback.
			customExports: (exports, { pkg }) => {
				pkg.typesVersions = {
					"*": Object.fromEntries(
						subpaths.map((name) => [name, [`./dist/${name}.d.cts`]]),
					),
				};

				return exports;
			},
		},
		publint: {
			strict: true,
		},
		attw: {
			level: "error",
		},
	},
	test: {
		include: ["test/**/*.test.ts"],
		globalSetup: ["test/setup.ts"],
	},
});
