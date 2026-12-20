import { createServerFn } from "@tanstack/react-start";
import {
	type ChangeOwnPasswordInput,
	changeOwnPassword,
} from "../core/use-cases/account-password.ts";
import { getOwnAccount } from "../core/use-cases/clinic-settings.ts";
import { clinicOnly, clinicRequest, runAction } from "./action.ts";
import { withClinic } from "./clinic-middleware.ts";
import { repositories, sessionAccount } from "./session.ts";

/** What "Minha conta" shows about the signed-in user. */
export const getMyAccount = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicOnly)
	.handler(async ({ context: { clinicContext: context } }) =>
		getOwnAccount(repositories(), context),
	);

/**
 * The signed-in user changes their own password. It goes through the clinic
 * middleware like everything else (there is no signed-in area outside a
 * clinic), but whose password changes is the session's user, never an input.
 */
export const changeMyPassword = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<ChangeOwnPasswordInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => changeOwnPassword(sessionAccount(), context, data.input));
	});
