import type { StandardSchemaV1 } from "@standard-schema/spec";

/** Formats a schema issue as its message, prefixed with the path of the value. */
export const formatIssue = ({ message, path }: StandardSchemaV1.Issue) => {
	const keys = path?.map((segment) =>
		String(typeof segment === "object" ? segment.key : segment),
	);

	return keys === undefined || keys.length === 0 ? message : `${keys.join(".")}: ${message}`;
};
