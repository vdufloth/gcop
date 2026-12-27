import { createServerFn } from "@tanstack/react-start";
import { publicLogoPath } from "../core/domain/logo.ts";
import {
	getClinicLogoToken,
	removeClinicLogo,
	saveClinicLogo,
} from "../core/use-cases/clinic-logo.ts";
import {
	getClinicSettings,
	listClinicMembers,
	type UpdateClinicSettingsInput,
	updateClinicSettings,
} from "../core/use-cases/clinic-settings.ts";
import { listChartOfAccounts } from "../core/use-cases/expense-categories.ts";
import {
	type CreatePartnerInput,
	createPartner,
	listPartners,
	type SetPartnerActiveInput,
	setPartnerActive,
	type UpdatePartnerInput,
	updatePartner,
} from "../core/use-cases/partners.ts";
import { listPayers } from "../core/use-cases/payers.ts";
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
import {
	clinicOnly,
	clinicRequest,
	clinicUpload,
	runAction,
	uploadedBytes,
} from "./action.ts";
import { withClinic } from "./clinic-middleware.ts";
import { repositories } from "./session.ts";

/** Everything the settings screen shows. */
export const getSettings = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicOnly)
	.handler(async ({ context: { clinicContext: context } }) => {
		const repos = repositories();
		const [partners, payers, procedures, paymentMethods, members, logoToken, chart] =
			await Promise.all([
				listPartners(repos, context),
				listPayers(repos, context),
				listProcedures(repos, context),
				listPaymentMethods(repos, context),
				listClinicMembers(repos, context),
				getClinicLogoToken(repos, context),
				listChartOfAccounts(repos, context),
			]);
		return {
			clinic: getClinicSettings(context),
			logoUrl: logoToken === null ? null : publicLogoPath(logoToken),
			partners,
			payers,
			procedures,
			paymentMethods,
			members: members.map(({ name, email, role }) => ({ name, email, role })),
			chart: chart.groups,
		};
	});

export const saveClinicSettings = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<UpdateClinicSettingsInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => updateClinicSettings(repositories(), context, data.input));
	});

/**
 * Stores the clinic's logo. The image travels as a form (`clinicUploadForm`),
 * not as JSON; what it is gets decided by the use case, from its bytes.
 */
export const uploadClinicLogo = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicUpload)
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(async () =>
			saveClinicLogo(repositories(), context, {
				bytes: await uploadedBytes(data.input),
			}),
		);
	});

export const deleteClinicLogo = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicOnly)
	.handler(async ({ context: { clinicContext: context } }) => {
		return runAction(() => removeClinicLogo(repositories(), context));
	});

export const addPartner = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<CreatePartnerInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => createPartner(repositories(), context, data.input));
	});

export const savePartner = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<UpdatePartnerInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => updatePartner(repositories(), context, data.input));
	});

export const togglePartner = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<SetPartnerActiveInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => setPartnerActive(repositories(), context, data.input));
	});

export const addProcedure = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<CreateProcedureInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => createProcedure(repositories(), context, data.input));
	});

export const saveProcedure = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<RenameProcedureInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => renameProcedure(repositories(), context, data.input));
	});

export const toggleProcedure = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<SetProcedureActiveInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => setProcedureActive(repositories(), context, data.input));
	});

export const addPaymentMethod = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<CreatePaymentMethodInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => createPaymentMethod(repositories(), context, data.input));
	});

export const savePaymentMethod = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<RenamePaymentMethodInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => renamePaymentMethod(repositories(), context, data.input));
	});

export const togglePaymentMethod = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<SetPaymentMethodActiveInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => setPaymentMethodActive(repositories(), context, data.input));
	});
