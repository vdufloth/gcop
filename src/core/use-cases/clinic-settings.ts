import { z } from "zod";
import { CLINIC_THEME_IDS, type ClinicTheme } from "../domain/clinic-theme.ts";
import { MAX_DUE_DAY, MIN_DUE_DAY } from "../domain/expense-series.ts";
import { compareNames } from "../domain/text.ts";
import type { ClinicMember, ClinicSettings, Repositories } from "../ports/index.ts";
import { type ClinicContext, DomainError } from "./context.ts";
import { rateBps, recordName } from "./shared.ts";

export const updateClinicSettingsInput = z.object({
	name: recordName,
	/** Tax on invoiced revenue. Only appointments created from now on use the new rate. */
	taxRateBps: rateBps,
	followUpAlertDays: z
		.number({ error: "Informe a antecedência do alerta." })
		.int("A antecedência deve ser um número inteiro de dias.")
		.min(0, "A antecedência deve ficar entre 0 e 365 dias.")
		.max(365, "A antecedência deve ficar entre 0 e 365 dias."),
	/** One of the ready-made themes (`core/domain/clinic-theme.ts`). */
	theme: z.enum(CLINIC_THEME_IDS as [ClinicTheme, ...ClinicTheme[]], {
		error: "Escolha um dos temas oferecidos.",
	}),
	/** Day of the month after in which a partner's transfer falls due. */
	transferDueDay: z
		.number({ error: "Informe o dia do vencimento do repasse." })
		.int("O dia do vencimento deve ficar entre 1 e 31.")
		.min(MIN_DUE_DAY, "O dia do vencimento deve ficar entre 1 e 31.")
		.max(MAX_DUE_DAY, "O dia do vencimento deve ficar entre 1 e 31."),
});

export type UpdateClinicSettingsInput = z.input<typeof updateClinicSettingsInput>;

export function getClinicSettings(context: ClinicContext): ClinicSettings {
	const { name, taxRateBps, followUpAlertDays, theme, transferDueDay } = context.clinic;
	return { name, taxRateBps, followUpAlertDays, theme, transferDueDay };
}

/**
 * Changes the clinic's name, parameters and theme. Existing appointments keep the
 * tax rate frozen on them.
 */
export async function updateClinicSettings(
	repos: Pick<Repositories, "clinics">,
	context: ClinicContext,
	rawInput: unknown,
): Promise<ClinicSettings> {
	const settings = updateClinicSettingsInput.parse(rawInput);
	await repos.clinics.updateSettings(context.clinic.id, settings);
	return settings;
}

/** Users with access to the clinic, by name. */
export async function listClinicMembers(
	repos: Pick<Repositories, "clinics">,
	context: ClinicContext,
): Promise<ClinicMember[]> {
	const members = await repos.clinics.listMembers(context.clinic.id);
	return members.sort((a, b) => compareNames(a.name, b.name));
}

/**
 * The signed-in user as this clinic knows them: what "Minha conta" shows.
 *
 * Example: `getOwnAccount(repos, context)` → `{ name: "Pessoa Teste", email:
 * "teste@example.com", role: "owner" }`.
 */
export async function getOwnAccount(
	repos: Pick<Repositories, "clinics">,
	context: ClinicContext,
): Promise<Omit<ClinicMember, "userId">> {
	const members = await repos.clinics.listMembers(context.clinic.id);
	const own = members.find((member) => member.userId === context.userId);
	if (!own) throw new DomainError("not_found", "Conta não encontrada.");
	return { name: own.name, email: own.email, role: own.role };
}
