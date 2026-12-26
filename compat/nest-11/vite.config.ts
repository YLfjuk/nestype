import { defineConfig } from "vite-plus";

export default defineConfig({
	resolve: {
		// nestmore is a link to its source package, which has another NestJS version.
		dedupe: ["@nestjs/common"],
	},
});
