import { defineConfig } from "vite-plus";

export default defineConfig({
	fmt: {
		useTabs: true,
		tabWidth: 4,
		printWidth: 100,
		semi: true,
		singleQuote: false,
		jsxSingleQuote: false,
		quoteProps: "as-needed",
		bracketSpacing: true,
		trailingComma: "all",
		arrowParens: "always",
		endOfLine: "lf",
		sortImports: {
			ignoreCase: true,
			newlinesBetween: true,
			sortSideEffects: false,
			partitionByComment: false,
			partitionByNewline: false,
			order: "asc",
			customGroups: [
				{
					groupName: "react",
					elementNamePattern: ["react", "react-**"],
				},
				{
					groupName: "scope",
					elementNamePattern: ["nestmore", "nestmore/**", "@nestmore/**"],
				},
			],
			internalPattern: ["@/"],
			groups: [
				"side_effect",
				"builtin",
				"external",
				"react",
				"scope",
				{
					newlinesBetween: false,
				},
				["internal", "subpath"],
				{
					newlinesBetween: false,
				},
				["parent", "sibling", "index"],
				["style", "side_effect_style"],
				"unknown",
			],
		},
		sortPackageJson: {
			sortScripts: false,
		},
		ignorePatterns: [
			"**/routeTree.gen.ts",
			"**/CHANGELOG.md",
			".agents/skills/**",
			".claude/**",
			"pnpm-lock.yaml",
			"skills-lock.json",
		],
	},
	lint: {
		plugins: ["typescript", "unicorn", "oxc", "import", "vitest"],
		categories: {
			correctness: "error",
			suspicious: "error",
		},
		rules: {
			// NestJS needs reflect-metadata loaded before its decorators run.
			"import/no-unassigned-import": ["error", { allow: ["reflect-metadata"] }],
			// NestJS modules are often empty classes with a decorator.
			"typescript/no-extraneous-class": ["error", { allowWithDecorator: true }],
			"import/consistent-type-specifier-style": ["error", "prefer-top-level"],
			"import/no-default-export": "error",
			"vitest/expect-expect": [
				"error",
				{ assertFunctionNames: ["expect", "expectTypeOf", "attest.instantiations"] },
			],
			"typescript/consistent-type-definitions": ["error", "type"],
			"typescript/consistent-type-imports": ["error", { fixStyle: "separate-type-imports" }],
		},
		overrides: [
			{
				files: ["**/vite.config.ts"],
				rules: { "import/no-default-export": "off" },
			},
		],
		options: {
			typeAware: true,
			typeCheck: true,
		},
	},
});
