import { useState } from "react";
import type { Cents } from "../core/domain/money.ts";

/**
 * The `key` of an amount field that follows another amount until someone
 * types in it: it changes with the followed amount (the field starts over with
 * it) and stops changing on the first keystroke, so the field being typed in
 * keeps its focus.
 *
 * Example: `const follow = useFollowKey(draft.amountCents)`, then `<MoneyInput
 * key={follow.key} onCentsChange={(cents) => { follow.stop(); change(cents); }} />`.
 */
export function useFollowKey(followedCents: Cents | null): {
	key: string;
	stop: () => void;
} {
	const [stopped, setStopped] = useState<string | null>(null);
	const key = stopped ?? `follows-${followedCents}`;
	return { key, stop: () => setStopped(key) };
}
