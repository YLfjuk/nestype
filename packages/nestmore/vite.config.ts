import { defaultClientConditions, defaultServerConditions, defineConfig } from "vite-plus";

import baseTsConfig from "../../tsconfig.base.json" with { type: "json" };

const {
	compilerOptions: {
		customConditions,
		customConditions: [devExports],
	},
} = baseTsConfig;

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
		entry: {
			index: "src/index.ts",
		},
		// NestJS 10 and 11 applications are CommonJS; NestJS 12 is ESM-only.
		format: ["esm", "cjs"],
		platform: "neutral",
		dts: true,
		sourcemap: true,
		exports: {
			devExports,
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
	},
});
