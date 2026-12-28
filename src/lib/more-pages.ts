import { isRedirect } from "@tanstack/react-router";

/**
 * A list loaded a page at a time, grown to what it was when it was left: asks
 * for the next page until `isEnough` or the end. When one does not come, the
 * list goes as far as it got, and "Mostrar mais" asks for the rest.
 *
 * Example: `await grownTo(first, { isEnough: (list) => list.rows.length >= 100,
 * more: async (list) => append(list, await find({ after: list.nextCursor })) })`.
 */
export async function grownTo<List extends { nextCursor: unknown }>(
	first: List,
	{
		isEnough,
		more,
	}: { isEnough: (list: List) => boolean; more: (list: List) => Promise<List> },
): Promise<List> {
	let list = first;
	while (list.nextCursor !== null && !isEnough(list)) {
		const next = await more(list).catch((error: unknown) => {
			// The session ended: that is not a page missing.
			if (isRedirect(error)) throw error;
			return null;
		});
		if (next === null) break;
		list = next;
	}
	return list;
}
