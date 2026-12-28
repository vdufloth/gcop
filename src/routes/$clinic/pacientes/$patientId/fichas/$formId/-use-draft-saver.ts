import { useBlocker } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { questionnaireOf } from "../../../../../../core/domain/health-form/questionnaire.ts";
import type { HealthFormDetail } from "../../../../../../core/use-cases/health-forms.ts";
import { readSignedIn } from "../../../../../../lib/session-gate.ts";
import {
	isInputDiscarded,
	registerUnsaved,
} from "../../../../../../lib/unsaved-input.ts";
import {
	getHealthFormRecord,
	saveHealthFormDraft,
} from "../../../../../../server/health-forms.functions.ts";
import { createDraftSaver, type DraftSaver, type SaveState } from "./-draft-saver.ts";

/**
 * Keeps a draft saved on the server while it is filled in: a moment after each
 * change, before leaving the page and when the phone puts it in the background
 * (the system may close it there). Nothing is kept on the device.
 *
 * Example: `const { state, saver } = useDraftSaver(clinic, form)`.
 */
export function useDraftSaver(
	clinic: string,
	form: HealthFormDetail,
): { state: SaveState; saver: DraftSaver } {
	const [state, setState] = useState<SaveState>({ status: "saved" });
	const [saver] = useState(() =>
		createDraftSaver({
			version: form.version,
			questionnaire: questionnaireOf(form.questionnaireVersion),
			onState: setState,
			server: {
				save: (fields, version) =>
					saveHealthFormDraft({
						data: { clinicSlug: clinic, input: { ...fields, id: form.id, version } },
					}),
				async read() {
					const stored = await readSignedIn(() =>
						getHealthFormRecord({
							data: { clinicSlug: clinic, input: { id: form.id } },
						}),
					);
					return { version: stored.version, fields: stored };
				},
			},
		}),
	);

	useEffect(() => {
		const onHidden = () => {
			if (document.visibilityState !== "hidden" || !saver.isUnsaved()) return;
			if (!saver.isWaitingForPerson()) saver.flush();
		};
		document.addEventListener("visibilitychange", onHidden);
		const forget = registerUnsaved(saver.isUnsaved);
		return () => {
			forget();
			document.removeEventListener("visibilitychange", onHidden);
			saver.abandon();
		};
	}, [saver]);

	useBlocker({
		shouldBlockFn: async () => {
			if (isInputDiscarded() || !saver.isUnsaved()) return false;
			if ((await saver.flush()) !== null) return false;
			// Given up meanwhile, in the question of the session that ended.
			if (isInputDiscarded()) return false;
			return !window.confirm(
				"As últimas respostas não foram salvas. Sair mesmo assim e perdê-las?",
			);
		},
		enableBeforeUnload: () => !isInputDiscarded() && saver.isUnsaved(),
	});

	return { state, saver };
}
