import { useRef } from "react";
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

/**
 * Turns registrations of a settings list on and off, one tap each
 * (`useOneTap`). A second tap on an item still being saved is ignored: the
 * switch shows the old state until the list comes back.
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
	const saving = useRef(new Set<string>());
	return async (id, active) => {
		if (saving.current.has(id)) return;
		saving.current.add(id);
		try {
			await save(
				() => toggle({ data: { clinicSlug: clinic, input: { id, active } } }),
				active ? said.reactivated : said.deactivated,
			);
		} finally {
			saving.current.delete(id);
		}
	};
}
