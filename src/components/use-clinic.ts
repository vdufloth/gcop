import { getRouteApi } from "@tanstack/react-router";
import { useMemo } from "react";
import {
	type ChoicesOwner,
	deviceStorage,
	type EntryChoices,
	type ReportChoices,
	readEntryChoices,
	readReportChoices,
	rememberEntryChoices,
	rememberReportChoices,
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
	const owner = useChoicesOwner();
	return useMemo(
		() => ({
			read: (): Partial<EntryChoices> => readEntryChoices(deviceStorage(), owner),
			remember: (choices: Partial<EntryChoices>): void =>
				rememberEntryChoices(deviceStorage(), owner, choices),
		}),
		[owner],
	);
}

/**
 * The option of the partner report this user last chose on this device
 * (patients by initials or by full name, the default), and how to remember a
 * new one. Like `useEntryChoices`, read it in an effect or an event handler.
 *
 * Example: `const choices = useReportChoices(); choices.remember({ hidePatientNames: true })`.
 */
export function useReportChoices() {
	const owner = useChoicesOwner();
	return useMemo(
		() => ({
			read: (): ReportChoices => readReportChoices(deviceStorage(), owner),
			remember: (choices: ReportChoices): void =>
				rememberReportChoices(deviceStorage(), owner, choices),
		}),
		[owner],
	);
}

/** Whose choices this device keeps: the signed-in user, in this clinic. */
function useChoicesOwner(): ChoicesOwner {
	const { shell } = clinicRoute.useRouteContext();
	const clinic = shell.clinic.slug;
	const userId = shell.userId;
	return useMemo(() => ({ clinic, userId }), [clinic, userId]);
}
