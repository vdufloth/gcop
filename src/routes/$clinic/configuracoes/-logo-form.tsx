import { useRouter } from "@tanstack/react-router";
import { ImageUp, Trash2 } from "lucide-react";
import { type ChangeEvent, useRef, useState } from "react";
import { ClinicLogo } from "../../../components/clinic-logo.tsx";
import { ConfirmDialog } from "../../../components/confirm-dialog.tsx";
import type { SubmitOutcome } from "../../../components/form-dialog.tsx";
import { FormRefusal } from "../../../components/form-refusal.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { useRefusal } from "../../../components/use-refusal.ts";
import { prepareLogoFile } from "../../../lib/logo-file.ts";
import { failureText } from "../../../lib/session-gate.ts";
import { toast } from "../../../lib/toasts.ts";
import { clinicUploadForm } from "../../../server/action.ts";
import {
	deleteClinicLogo,
	uploadClinicLogo,
} from "../../../server/settings.functions.ts";

const ACCEPTED = "image/png,image/jpeg,image/webp";
/** The picker sends at once: there are no fields to mark. */
const NO_FORM = { current: null };
const UPLOAD_FAILED = "Não foi possível enviar a imagem. Tente de novo.";

/**
 * The clinic's logo: the current image, and choosing, replacing or removing
 * it. Picking a file sends it at once (there is nothing else to fill in).
 */
export function LogoForm({
	clinic,
	clinicName,
	logoUrl,
}: {
	clinic: string;
	clinicName: string;
	logoUrl: string | null;
}) {
	const router = useRouter();
	const picker = useRef<HTMLInputElement>(null);
	const [pending, setPending] = useState(false);
	const refusal = useRefusal(NO_FORM);
	const [removing, setRemoving] = useState(false);

	/** Sends the picked file; answers the problem to show, or null. */
	async function send(picked: File): Promise<string | null> {
		const prepared = await prepareLogoFile(picked);
		if ("problem" in prepared) return prepared.problem;
		const result = await uploadClinicLogo({
			data: clinicUploadForm(clinic, prepared.file),
		});
		return result.ok ? null : result.message;
	}

	async function onPick(event: ChangeEvent<HTMLInputElement>) {
		const input = event.currentTarget;
		const picked = input.files?.[0];
		// Cleared so picking the same file again fires a change.
		input.value = "";
		if (!picked) return;
		setPending(true);
		const problem = await send(picked).catch((error) =>
			failureText(error, UPLOAD_FAILED),
		);
		setPending(false);
		if (problem) return refusal.refuse({ error: problem });
		refusal.clear();
		await router.invalidate();
		toast.success("Logo salvo.");
	}

	async function remove(): Promise<SubmitOutcome> {
		const result = await deleteClinicLogo({ data: { clinicSlug: clinic } });
		if (!result.ok) return { error: result.message };
		refusal.clear();
		await router.invalidate();
		toast.success("Logo removido.");
		return "done";
	}

	return (
		<section
			aria-labelledby="clinic-logo-title"
			className="flex max-w-md flex-col gap-3"
		>
			<div>
				<h2 id="clinic-logo-title" className="text-sm font-medium">
					Logo da clínica
				</h2>
				<p className="text-xs text-muted-foreground">
					Aparece no alto do app, na tela de entrada e no que se imprime do relatório do
					parceiro e do Resumo. É pública: quem tiver o endereço da clínica vê o logo e
					o nome. PNG, JPEG ou WebP; imagens grandes são reduzidas ao enviar.
				</p>
			</div>
			<div className="flex min-h-24 items-center justify-center rounded-lg border bg-white p-3">
				<ClinicLogo
					src={logoUrl}
					name={`Logo de ${clinicName}`}
					className="max-h-24 max-w-full"
					fallback={
						<p className="text-sm text-muted-foreground">Nenhum logo cadastrado.</p>
					}
				/>
			</div>
			<input
				ref={picker}
				type="file"
				accept={ACCEPTED}
				aria-label="Arquivo do logo"
				className="sr-only"
				tabIndex={-1}
				onChange={onPick}
			/>
			<FormRefusal refusal={refusal} pending={pending} />
			<div className="flex flex-wrap gap-2">
				<Button
					type="button"
					variant="outline"
					// Not `disabled`: the focus would go to the page while it sends.
					aria-disabled={pending}
					className="aria-disabled:opacity-50"
					onClick={() => (pending ? undefined : picker.current?.click())}
				>
					<ImageUp aria-hidden="true" />
					{pending ? "Enviando…" : logoUrl ? "Trocar imagem" : "Escolher imagem"}
				</Button>
				{logoUrl ? (
					<Button
						type="button"
						variant="ghost"
						aria-disabled={pending}
						className="aria-disabled:opacity-50"
						onClick={() => (pending ? undefined : setRemoving(true))}
					>
						<Trash2 aria-hidden="true" />
						Remover
					</Button>
				) : null}
			</div>
			<ConfirmDialog
				open={removing}
				onOpenChange={setRemoving}
				title="Remover o logo?"
				destructive
				description="O alto do app e o relatório do parceiro voltam a mostrar só o nome da clínica."
				confirmLabel="Remover"
				pendingLabel="Removendo…"
				onConfirm={remove}
			/>
		</section>
	);
}
