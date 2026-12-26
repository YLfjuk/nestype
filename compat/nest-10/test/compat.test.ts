import "reflect-metadata";

import { createRequire } from "node:module";

import { ConfigurableModuleBuilder, Controller, Post } from "@nestjs/common";
import type { ConfigurableModuleAsyncOptions, Provider } from "@nestjs/common";
import { ConfigModule, ConfigService, registerAs } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import { describe, expect, expectTypeOf, it } from "vite-plus/test";

import { defineCompatSuite } from "@nestmore/compat-suite";
import * as nestmore from "nestmore";
import * as nestmoreConfig from "nestmore/config";
import * as nestmoreHttp from "nestmore/http";

defineCompatSuite({
	nestmore,
	nestmoreConfig,
	nestmoreHttp,
	vitest: { describe, expect, it },
	NestFactory,
	Controller,
	Post,
	ConfigurableModuleBuilder,
	ConfigModule,
	ConfigService,
	registerAs,
	requireCommonJs: createRequire(import.meta.url),
});

it("builds providers and async options that match this version's types", () => {
	const DB_URL = nestmore.token<string>()("DB_URL");

	expectTypeOf(nestmore.provide(DB_URL, { useValue: "" })).toExtend<Provider>();
	expectTypeOf(
		nestmore.provide(DB_URL, { inject: [], useFactory: () => "" }),
	).toExtend<Provider>();
	expectTypeOf(nestmore.factory({ inject: [DB_URL], useFactory: (url) => ({ url }) })).toExtend<
		ConfigurableModuleAsyncOptions<{ url: string }>
	>();
});
