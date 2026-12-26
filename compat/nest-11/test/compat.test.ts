import "reflect-metadata";

import { createRequire } from "node:module";

import type { Provider } from "@nestjs/common";
import { ConfigModule, ConfigService, registerAs } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import { describe, expect, expectTypeOf, it } from "vite-plus/test";

import { defineCompatSuite } from "@nestmore/compat-suite";
import * as nestmore from "nestmore";

defineCompatSuite({
	vitest: { describe, expect, it },
	NestFactory,
	ConfigModule,
	ConfigService,
	registerAs,
	requireCommonJs: createRequire(import.meta.url),
});

it("builds providers that match this version's Provider type", () => {
	const DB_URL = nestmore.token<string>()("DB_URL");

	expectTypeOf(nestmore.provide(DB_URL, { useValue: "" })).toExtend<Provider>();
	expectTypeOf(
		nestmore.provide(DB_URL, { inject: [], useFactory: () => "" }),
	).toExtend<Provider>();
});
