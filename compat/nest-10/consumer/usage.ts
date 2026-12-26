// The examples from the package README, typechecked the way a NestJS 10
// application would. Keep them in sync.
import { Inject, Injectable, Module } from "@nestjs/common";
import { ConfigModule, ConfigService, registerAs } from "@nestjs/config";
import { z } from "zod";

import { optional, provide, token } from "nestmore";
import type { TokenValue } from "nestmore";
import { validated } from "nestmore/config";
import type { ConfigShape, TypedConfigService } from "nestmore/config";

type Database = {
	readonly url: string;
};

class Logger {
	readonly name: string = "logger";
}

class ConsoleLogger extends Logger {}

class Metrics {
	readonly count: number = 0;
}

declare const connect: (url: string, options?: { logger: Logger; metrics?: Metrics }) => Database;

const DB_URL = token<string>()("DB_URL");
const DB = token<Database>()(Symbol("DB"));
const PRIMARY_DB = token<Database>()(Symbol("PRIMARY_DB"));
const PORT = token<number>()("PORT");

const dbConfig = registerAs(
	"db",
	validated(z.object({ host: z.string(), port: z.coerce.number() }), () => ({
		host: process.env.DB_HOST!,
		port: process.env.DB_PORT,
	})),
);

const DB_CONFIG = dbConfig.KEY;

type DbConfig = TokenValue<typeof dbConfig>;

type DbOptions = {
	readonly host: string;
	readonly port: number;
};

const DB_OPTIONS = token<DbOptions>()("DB_OPTIONS");

type AppConfigShape = ConfigShape<{ db: typeof dbConfig }>;

const AppConfig = token<TypedConfigService<AppConfigShape>>()(ConfigService);

@Injectable()
class UsersRepository {
	constructor(@Inject(DB) readonly db: TokenValue<typeof DB>) {}
}

@Injectable()
class DbHealth {
	constructor(@Inject(dbConfig.KEY) readonly config: DbConfig) {}
}

@Module({
	imports: [ConfigModule.forRoot({ load: [dbConfig] })],
	providers: [
		UsersRepository,
		DbHealth,
		provide(DB_OPTIONS, { useExisting: dbConfig }),
		provide(DB_URL, { useValue: "postgres://localhost" }),
		provide(Logger, { useClass: ConsoleLogger }),
		provide(PRIMARY_DB, { useExisting: DB }),
		provide(DB, {
			inject: [DB_URL, Logger, optional(Metrics)],
			useFactory: (url, logger, metrics) => connect(url, { logger, metrics }),
		}),
		provide(DB, {
			inject: [dbConfig],
			useFactory: ({ host, port }) => connect(`postgres://${host}:${port}`),
		}),
		provide(DB, {
			inject: [DB_CONFIG],
			useFactory: (config) => connect(`postgres://${config.host}:${config.port}`),
		}),
		provide(PORT, {
			inject: [AppConfig],
			useFactory: (config) => config.getOrThrow("db.port"),
		}),
	],
})
export class AppModule {}
