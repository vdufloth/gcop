import { useState } from "react";
import type { ActionResult, ClinicRequest } from "../server/action.ts";
import { useOneTap } from "./use-one-tap.ts";

/** The server function that turns a registration on or off. */
export type ToggleActive = (options: {
	data: ClinicRequest<{ id: string; active: boolean }>;
}) => Promise<ActionResult<unknown>>;

/** What the notice says after each change ("Parceiro reativado."). */
export interface ToggleSaid {
	reactivated: string;
	deactivated: string;
}

/** Which change of each item is being saved. */
export interface ToggleGate {
	/** False when that same change is already being saved. */
	enter: (id: string, active: boolean) => boolean;
	/** The change was answered; a newer one of the same item stays. */
	leave: (id: string, active: boolean) => void;
}

/**
 * Tells a repeated tap from a new one by the state asked for. The switch shows
 * the old state until the list comes back, so a second tap before that asks for
 * the same and is refused. Once it shows the new state, a tap asks for the
 * opposite and goes through, even if the save before it has not wound up yet.
 *
 * Example: `gate.enter("a", false)` → `true`; again → `false`;
 * `gate.enter("a", true)` → `true`.
 */
export function createToggleGate(): ToggleGate {
	const saving = new Map<string, boolean>();
	return {
		enter(id, active) {
			if (saving.get(id) === active) return false;
			saving.set(id, active);
			return true;
		},
		leave(id, active) {
			if (saving.get(id) === active) saving.delete(id);
		},
	};
}

/**
 * Turns registrations of a settings list on and off, one tap each
 * (`useOneTap`). A repeated tap on an item still being saved is ignored
 * (`createToggleGate`).
 *
 * Example: `const toggle = useToggleActive(clinic, togglePayer, { reactivated:
 * "Pagador reativado.", deactivated: "Pagador desativado." })`, then
 * `<ActiveSwitch name={payer.name} active={payer.active}
 * onChange={(active) => toggle(payer.id, active)} />`.
 */
export function useToggleActive(
	clinic: string,
	toggle: ToggleActive,
	said: ToggleSaid,
): (id: string, active: boolean) => Promise<void> {
	const save = useOneTap();
	const [gate] = useState(createToggleGate);
	return async (id, active) => {
		if (!gate.enter(id, active)) return;
		try {
			await save(
				() => toggle({ data: { clinicSlug: clinic, input: { id, active } } }),
				active ? said.reactivated : said.deactivated,
			);
		} finally {
			gate.leave(id, active);
		}
	};
}
