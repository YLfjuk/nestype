import { defineConfig } from "vite-plus";

import config from "./vite.config.ts";

// Leaves out the type counting of test/setup.ts, which collides with the gap check.
export default defineConfig({
	...config,
	test: { include: ["test/**/*.oracle.test.ts"] },
});
