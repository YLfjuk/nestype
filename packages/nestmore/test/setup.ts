import { setup as setupAttest } from "@ark/attest";
import type { TestProject } from "vite-plus/test/node";

export { teardown } from "@ark/attest";

export const setup = ({ config }: TestProject) => {
	setupAttest({
		checker: "tsgo",
		benchPercentThreshold: 5,
		formatCmd: "vp fmt",
		// attest finds a count by its line number, which an edit in watch mode moves.
		...(config.watch && { skipTypes: true }),
	});
};
