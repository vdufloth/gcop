import { useRouter } from "@tanstack/react-router";
import { ImageUp, Trash2 } from "lucide-react";
import {
	type ChangeEvent,
	type ReactNode,
	type RefObject,
	useEffect,
	useRef,
	useState,
} from "react";
import { ClinicBrand } from "../../../components/clinic-brand.tsx";
import { ClinicLogo } from "../../../components/clinic-logo.tsx";
import { ConfirmDialog } from "../../../components/confirm-dialog.tsx";
import type { SubmitOutcome } from "../../../components/form-dialog.tsx";
import { FormRefusal } from "../../../components/form-refusal.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { useUnsavedInput } from "../../../components/use-dirty-guard.ts";
import { useRefusal } from "../../../components/use-refusal.ts";
import { dataUrlOf, prepareLogoFile } from "../../../lib/logo-file.ts";
import { failureText } from "../../../lib/session-gate.ts";
import { toast } from "../../../lib/toasts.ts";
import { clinicUploadForm } from "../../../server/action.ts";
import {
	deleteClinicLogo,
	uploadClinicLogo,
} from "../../../server/settings.functions.ts";

const ACCEPTED = "image/png,image/jpeg,image/webp";
/** There are no fields to mark, only the file. */
const NO_FORM = { current: null };
const OPEN_FAILED = "Não foi possível abrir a imagem. Tente de novo.";
const UPLOAD_FAILED = "Não foi possível enviar a imagem. Tente de novo.";

/** A picked image, ready to be sent; `url` holds it for the preview. */
interface PickedLogo {
	file: Blob;
	url: string;
}

/**
 * The clinic's logo: the current image, and choosing, replacing or removing
 * it. A picked image is first shown as it will look at the top of the app, in
 * this browser only; "Salvar logo" is what sends it.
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
	const refusal = useRefusal(NO_FORM);
	const pickButton = useRef<HTMLButtonElement>(null);
	const [picked, setPicked] = useState<PickedLogo | null>(null);
	const [removing, setRemoving] = useState(false);

	const previewing = useRef(false);
	// The preview's buttons are gone, and the focus with them: it goes to the way
	// to choose another image, unless the person has already gone elsewhere.
	useEffect(() => {
		const closed = previewing.current && picked === null;
		previewing.current = picked !== null;
		if (closed && document.activeElement === document.body) {
			pickButton.current?.focus({ preventScroll: true });
		}
	}, [picked]);

	/** Back to the current logo. */
	function closePreview() {
		refusal.clear();
		setPicked(null);
	}

	async function onSaved() {
		await router.invalidate();
		closePreview();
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
			{picked ? (
				<LogoPreview
					clinic={clinic}
					clinicName={clinicName}
					picked={picked}
					refusal={refusal}
					onCancel={closePreview}
					onSaved={onSaved}
				/>
			) : (
				<>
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
					<LogoPicker
						label={logoUrl ? "Trocar imagem" : "Escolher imagem"}
						buttonRef={pickButton}
						refusal={refusal}
						onPicked={setPicked}
					>
						{logoUrl ? (
							<Button type="button" variant="ghost" onClick={() => setRemoving(true)}>
								<Trash2 aria-hidden="true" />
								Remover
							</Button>
						) : null}
					</LogoPicker>
				</>
			)}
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

type LogoRefusal = ReturnType<typeof useRefusal>;

/** The button that opens the file picker; `children`: what goes beside it. */
function LogoPicker({
	label,
	buttonRef,
	refusal,
	onPicked,
	children,
}: {
	label: string;
	buttonRef: RefObject<HTMLButtonElement | null>;
	refusal: LogoRefusal;
	onPicked: (picked: PickedLogo) => void;
	children: ReactNode;
}) {
	const input = useRef<HTMLInputElement>(null);
	const [opening, setOpening] = useState(false);

	/** Reads and, when large, shrinks the image, all in this browser. */
	async function open(source: File) {
		const prepared = await prepareLogoFile(source);
		if ("problem" in prepared) return refusal.refuse({ error: prepared.problem });
		const url = await dataUrlOf(prepared.file);
		refusal.clear();
		onPicked({ file: prepared.file, url });
	}

	async function onPick(event: ChangeEvent<HTMLInputElement>) {
		const source = event.currentTarget.files?.[0];
		// Cleared so picking the same file again fires a change.
		event.currentTarget.value = "";
		if (!source || opening) return;
		setOpening(true);
		await open(source).catch(() => refusal.refuse({ error: OPEN_FAILED }));
		setOpening(false);
	}

	return (
		<>
			<input
				ref={input}
				type="file"
				accept={ACCEPTED}
				aria-label="Arquivo do logo"
				className="sr-only"
				tabIndex={-1}
				onChange={onPick}
			/>
			<FormRefusal refusal={refusal} pending={opening} />
			<div className="flex flex-wrap gap-2">
				<Button
					ref={buttonRef}
					type="button"
					variant="outline"
					// Not `disabled`: the focus would go to the page meanwhile.
					aria-disabled={opening}
					className="aria-disabled:opacity-50"
					onClick={() => (opening ? undefined : input.current?.click())}
				>
					<ImageUp aria-hidden="true" />
					{opening ? "Abrindo…" : label}
				</Button>
				{children}
			</div>
		</>
	);
}

/** The picked image as the top of the app will show it, to be saved or not. */
function LogoPreview({
	clinic,
	clinicName,
	picked,
	refusal,
	onCancel,
	onSaved,
}: {
	clinic: string;
	clinicName: string;
	picked: PickedLogo;
	refusal: LogoRefusal;
	onCancel: () => void;
	onSaved: () => Promise<void>;
}) {
	const saveButton = useRef<HTMLButtonElement>(null);
	const [saving, setSaving] = useState(false);
	useUnsavedInput(true);
	// The button that had the focus gave its place to these.
	useEffect(() => saveButton.current?.focus(), []);

	async function send() {
		const data = clinicUploadForm(clinic, picked.file);
		const result = await uploadClinicLogo({ data });
		if (result.ok) await onSaved();
		else refusal.refuse({ error: result.message });
	}

	async function save() {
		if (saving) return;
		setSaving(true);
		await send().catch((error) =>
			refusal.refuse({ error: failureText(error, UPLOAD_FAILED) }),
		);
		setSaving(false);
	}

	return (
		<>
			<figure className="flex flex-col gap-2">
				<figcaption id="logo-preview-note" className="text-sm">
					Prévia: assim fica no alto do app. O logo ainda não foi salvo.
				</figcaption>
				<BrandPreview brand={{ name: clinicName, logoUrl: picked.url }} />
			</figure>
			<FormRefusal refusal={refusal} pending={saving} />
			<div className="flex flex-wrap gap-2">
				<Button
					ref={saveButton}
					type="button"
					aria-disabled={saving}
					aria-describedby="logo-preview-note"
					className="aria-disabled:opacity-50"
					onClick={save}
				>
					{saving ? "Salvando…" : "Salvar logo"}
				</Button>
				<Button
					type="button"
					variant="outline"
					aria-disabled={saving}
					className="aria-disabled:opacity-50"
					onClick={() => (saving ? undefined : onCancel())}
				>
					Cancelar
				</Button>
			</div>
		</>
	);
}

/**
 * The header, or the top of the sidebar where there is one (`xl`), as drawn
 * there. The padding at the right leaves the brand the width it has in the real
 * one, whose button (the account's, or the fold's) is not drawn here: in the header,
 * the screen less 84 px, from a box 34 px narrower than it with its borders; in
 * the sidebar, 167 px. clinic-logo.spec.ts compares both with the real ones.
 */
function BrandPreview({ brand }: { brand: { name: string; logoUrl: string } }) {
	return (
		<>
			<div className="app-band flex items-center rounded-lg border py-2 pr-[34px] pl-4 xl:hidden">
				<ClinicBrand clinic={brand} />
			</div>
			<div className="hidden w-58 rounded-lg border bg-sidebar py-3 pr-[47px] pl-4 xl:block">
				<ClinicBrand clinic={brand} narrow />
			</div>
		</>
	);
}
