import { describe, expect, it } from "vite-plus/test";

import * as nestmore from "nestmore";

describe("nestmore package", () => {
	it("resolves its own entry point through the development source condition", () => {
		expect(nestmore).toBeTypeOf("object");
	});
});
