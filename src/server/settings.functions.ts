import { createServerFn } from "@tanstack/react-start";
import {
	getClinicSettings,
	listClinicMembers,
	type UpdateClinicSettingsInput,
	updateClinicSettings,
} from "../core/use-cases/clinic-settings.ts";
import {
	type CreatePartnerInput,
	createPartner,
	listPartners,
	type SetPartnerActiveInput,
	setPartnerActive,
	type UpdatePartnerInput,
	updatePartner,
} from "../core/use-cases/partners.ts";
import {
	type CreatePaymentMethodInput,
	createPaymentMethod,
	listPaymentMethods,
	type RenamePaymentMethodInput,
	renamePaymentMethod,
	type SetPaymentMethodActiveInput,
	setPaymentMethodActive,
} from "../core/use-cases/payment-methods.ts";
import {
	type CreateProcedureInput,
	createProcedure,
	listProcedures,
	type RenameProcedureInput,
	renameProcedure,
	type SetProcedureActiveInput,
	setProcedureActive,
} from "../core/use-cases/procedures.ts";
import { clinicOnly, clinicRequest, runAction } from "./action.ts";
import { repositories, requireClinicContext } from "./session.ts";

/** Everything the settings screen shows. */
export const getSettings = createServerFn({ method: "GET" })
	.validator(clinicOnly)
	.handler(async ({ data }) => {
		const context = await requireClinicContext(data.clinicSlug);
		const repos = repositories();
		const [partners, procedures, paymentMethods, members] = await Promise.all([
			listPartners(repos, context),
			listProcedures(repos, context),
			listPaymentMethods(repos, context),
			listClinicMembers(repos, context),
		]);
		return {
			clinic: getClinicSettings(context),
			partners,
			procedures,
			paymentMethods,
			members: members.map(({ name, email, role }) => ({ name, email, role })),
		};
	});

export const saveClinicSettings = createServerFn({ method: "POST" })
	.validator(clinicRequest<UpdateClinicSettingsInput>())
	.handler(async ({ data }) => {
		const context = await requireClinicContext(data.clinicSlug);
		return runAction(() => updateClinicSettings(repositories(), context, data.input));
	});

export const addPartner = createServerFn({ method: "POST" })
	.validator(clinicRequest<CreatePartnerInput>())
	.handler(async ({ data }) => {
		const context = await requireClinicContext(data.clinicSlug);
		return runAction(() => createPartner(repositories(), context, data.input));
	});

export const savePartner = createServerFn({ method: "POST" })
	.validator(clinicRequest<UpdatePartnerInput>())
	.handler(async ({ data }) => {
		const context = await requireClinicContext(data.clinicSlug);
		return runAction(() => updatePartner(repositories(), context, data.input));
	});

export const togglePartner = createServerFn({ method: "POST" })
	.validator(clinicRequest<SetPartnerActiveInput>())
	.handler(async ({ data }) => {
		const context = await requireClinicContext(data.clinicSlug);
		return runAction(() => setPartnerActive(repositories(), context, data.input));
	});

export const addProcedure = createServerFn({ method: "POST" })
	.validator(clinicRequest<CreateProcedureInput>())
	.handler(async ({ data }) => {
		const context = await requireClinicContext(data.clinicSlug);
		return runAction(() => createProcedure(repositories(), context, data.input));
	});

export const saveProcedure = createServerFn({ method: "POST" })
	.validator(clinicRequest<RenameProcedureInput>())
	.handler(async ({ data }) => {
		const context = await requireClinicContext(data.clinicSlug);
		return runAction(() => renameProcedure(repositories(), context, data.input));
	});

export const toggleProcedure = createServerFn({ method: "POST" })
	.validator(clinicRequest<SetProcedureActiveInput>())
	.handler(async ({ data }) => {
		const context = await requireClinicContext(data.clinicSlug);
		return runAction(() => setProcedureActive(repositories(), context, data.input));
	});

export const addPaymentMethod = createServerFn({ method: "POST" })
	.validator(clinicRequest<CreatePaymentMethodInput>())
	.handler(async ({ data }) => {
		const context = await requireClinicContext(data.clinicSlug);
		return runAction(() => createPaymentMethod(repositories(), context, data.input));
	});

export const savePaymentMethod = createServerFn({ method: "POST" })
	.validator(clinicRequest<RenamePaymentMethodInput>())
	.handler(async ({ data }) => {
		const context = await requireClinicContext(data.clinicSlug);
		return runAction(() => renamePaymentMethod(repositories(), context, data.input));
	});

export const togglePaymentMethod = createServerFn({ method: "POST" })
	.validator(clinicRequest<SetPaymentMethodActiveInput>())
	.handler(async ({ data }) => {
		const context = await requireClinicContext(data.clinicSlug);
		return runAction(() => setPaymentMethodActive(repositories(), context, data.input));
	});
