// The examples from the package README, typechecked the way a NestJS 10
// application would. Keep them in sync.
import {
	ConfigurableModuleBuilder,
	Controller,
	Inject,
	Injectable,
	Module,
	Patch,
} from "@nestjs/common";
import { ConfigModule, ConfigService, registerAs } from "@nestjs/config";
import { z } from "zod";

import { buildModule, factory, InjectToken, optional, provide, token } from "nestmore";
import type { TokenValue } from "nestmore";
import { validated } from "nestmore/config";
import type { ConfigShape, TypedConfigService } from "nestmore/config";
import { ValidBody, ValidParam, ValidQuery } from "nestmore/http";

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

@Injectable()
class CheckedRepository {
	constructor(
		@InjectToken(DB) private readonly db: Database,
		@InjectToken(DB_CONFIG) private readonly config: DbConfig,
		// @ts-expect-error A Database is not a number.
		@InjectToken(DB) private readonly wrong: number,
	) {}

	describe() {
		return [this.db.url, this.config.host, this.wrong];
	}
}

const UpdateUserSchema = z.object({ name: z.string(), age: z.number().optional() });
type UpdateUser = z.infer<typeof UpdateUserSchema>;

@Controller("users")
class UsersController {
	@Patch(":id")
	update(
		@ValidParam("id", z.coerce.number()) id: number,
		@ValidBody(UpdateUserSchema) user: UpdateUser,
		@ValidQuery("notify", z.enum(["yes", "no"]).default("no")) notify: "yes" | "no",
		// @ts-expect-error The id is a number.
		@ValidParam("id", z.coerce.number()) wrong: string,
	) {
		return { id, user, notify, wrong };
	}
}

const { ConfigurableModuleClass } = new ConfigurableModuleBuilder<{
	readonly driver: "postgres" | "sqlite";
	readonly url: string;
}>()
	.setClassMethodName("forRoot")
	.build();

@Module({})
class DbModule extends ConfigurableModuleClass {}

type CacheOptions = {
	readonly url: string;
};

const { ConfigurableModuleClass: CacheModuleClass, MODULE_OPTIONS_TOKEN: CACHE_OPTIONS } =
	buildModule(new ConfigurableModuleBuilder<CacheOptions>().setClassMethodName("forRoot"));

@Module({
	providers: [
		provide(DB, { inject: [CACHE_OPTIONS], useFactory: (options) => connect(options.url) }),
	],
	exports: [DB],
})
class CacheModule extends CacheModuleClass {}

CacheModule.forRootAsync({
	inject: [DB_URL, Logger],
	// @ts-expect-error The parameters are in the wrong order.
	useFactory: (_logger: Logger, url: string) => ({ url }),
});

@Module({
	imports: [
		CacheModule.forRootAsync({
			imports: [ConfigModule.forFeature(dbConfig)],
			inject: [dbConfig, optional(Metrics)],
			useFactory: ({ host, port }, metrics) => ({ url: `${host}:${port}/${metrics?.count}` }),
		}),
		ConfigModule.forRoot({ load: [dbConfig] }),
		DbModule.forRootAsync(
			factory({
				imports: [ConfigModule.forFeature(dbConfig)],
				inject: [dbConfig],
				useFactory: ({ host, port }) => ({ driver: "postgres", url: `${host}:${port}` }),
			}),
		),
	],
	controllers: [UsersController],
	providers: [
		UsersRepository,
		DbHealth,
		CheckedRepository,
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
