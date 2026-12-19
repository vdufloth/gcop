import { getRouteApi } from "@tanstack/react-router";
import { useMemo } from "react";
import {
	type ChoicesOwner,
	deviceStorage,
	type EntryChoices,
	readEntryChoices,
	rememberEntryChoices,
} from "../lib/device-choices.ts";

const clinicRoute = getRouteApi("/$clinic");

/**
 * What forms and filters of the clinic offer (partners, procedures, payers,
 * payment methods, today, tax rate). Loaded once by the clinic layout and
 * reloaded by `router.invalidate()`, not on every list change.
 *
 * Example: `const { partners, today } = useClinicOptions()`.
 */
export function useClinicOptions() {
	return clinicRoute.useLoaderData();
}

export type ClinicOptions = ReturnType<typeof useClinicOptions>;

/**
 * The last entry choices of this user on this device, and how to remember new
 * ones. Read it in an effect or an event handler, not while rendering a page
 * the server also renders (the server has no device).
 *
 * Example: `const choices = useEntryChoices(); choices.remember({ hasInvoice: true })`.
 */
export function useEntryChoices() {
	const { shell } = clinicRoute.useRouteContext();
	const clinic = shell.clinic.slug;
	const userId = shell.userId;
	return useMemo(() => {
		const owner: ChoicesOwner = { clinic, userId };
		return {
			read: (): Partial<EntryChoices> => readEntryChoices(deviceStorage(), owner),
			remember: (choices: Partial<EntryChoices>): void =>
				rememberEntryChoices(deviceStorage(), owner, choices),
		};
	}, [clinic, userId]);
}
