import { useRouter } from "@tanstack/react-router";
import { X } from "lucide-react";
import {
	createContext,
	type FormEvent,
	type ReactNode,
	useContext,
	useRef,
	useState,
} from "react";
import { focusDialogStart, SAFE_ACTION_ATTRIBUTE } from "../lib/dialog-start.ts";
import {
	type FieldErrors,
	type FieldIds,
	placeProblems,
} from "../lib/field-problems.ts";
import { isOpenCombobox } from "../lib/open-combobox.ts";
import { failureText } from "../lib/session-gate.ts";
import type { InputProblem } from "../server/action.ts";
import { FieldErrorsProvider } from "./form-field.tsx";
import { FormRefusal } from "./form-refusal.tsx";
import { Button } from "./ui/button.tsx";
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "./ui/dialog.tsx";
import { useBackToClose } from "./use-back-to-close.ts";
import { confirmDiscard, useDirtyGuard } from "./use-dirty-guard.ts";
import { type Refusal, useRefusal } from "./use-refusal.ts";
import { useReturnFocus } from "./use-return-focus.ts";
import { useToastsAway } from "./use-toasts-away.ts";

/**
 * What a submit handler answers: "done" closes the dialog, "stay" keeps it
 * open (the handler changed what is shown), and a refusal is displayed: a
 * message for the whole form, messages under fields (`fields`, by the
 * control's `id`), or both. `conflict` marks the refusal of a change made over
 * an old copy of the record (edited, locked or deleted since): the dialog
 * then offers to reload.
 */
export type SubmitOutcome = "done" | "stay" | Refusal;

/**
 * The outcome for a server answer that is not ok. `ids`: the control of each
 * thing of the input, by its path; what is wrong with one of them is shown
 * under it, and the rest as the form's message.
 *
 * Example: `if (!result.ok) return failureOf(result, { name: "payer-name" })`.
 */
export function failureOf(
	result: { message: string; code?: string; problems?: InputProblem[] },
	ids: FieldIds = {},
): Refusal {
	const conflict = ["conflict", "locked", "not_found"].includes(result.code ?? "");
	const { fields, others } = placeProblems(result.problems ?? [], ids);
	if (Object.keys(fields).length === 0) return { error: result.message, conflict };
	return { error: others.join(" "), fields, conflict };
}

/** A button that leaves the form for something else (see `FormDialogProps.exits`). */
export interface FormExit {
	label: string;
	/** Runs after the dialog closed. */
	onLeave: () => void;
}

const LeaveForm = createContext<(onLeave: () => void) => void>((onLeave) => onLeave());

/**
 * For something among the fields that swaps the form for another one: leaves
 * like an exit does, asking "Descartar alterações?" first when something was
 * typed.
 *
 * Example: `const leave = useLeaveForm()`, then `leave(() => openTheOther())`.
 */
export function useLeaveForm(): (onLeave: () => void) => void {
	return useContext(LeaveForm);
}

interface FormDialogProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	title: string;
	description?: ReactNode;
	submitLabel?: string;
	/** On the submit button while the handler runs. */
	pendingLabel?: string;
	/** Shown when the handler throws (network down, server error). */
	failureMessage?: string;
	/** Hides the submit button: the dialog only informs (see `NoticeDialog`). */
	hideSubmit?: boolean;
	cancelLabel?: string;
	/**
	 * Ways out of the form to another dialog ("Encerrar…", "Excluir…"). They
	 * leave through the same question as closing: with something typed, the
	 * dialog first asks "Descartar alterações?".
	 */
	exits?: FormExit[];
	/**
	 * What only this form can tell is wrong with its fields, by `id`. Shown
	 * together with what the fields say of themselves (`required`, `max`, an
	 * amount that is not one: `problemsIn`), before `onSubmit` runs.
	 */
	check?: (form: FormData) => FieldErrors;
	/** What is typed here is not worth a question when it closes (a password). */
	disposable?: boolean;
	/** The submit button loses something: it is red. */
	destructive?: boolean;
	/** Attributes of the dialog's element (`COVER_DIALOG`, lib/page-cover.ts). */
	contentProps?: Record<`data-${string}`, string>;
	/**
	 * What the browser's "back" does instead of closing like Escape: answers
	 * whether the dialog goes away. Not called while the handler runs.
	 */
	onBack?: () => boolean;
	onSubmit: (form: FormData) => Promise<SubmitOutcome>;
	/** The fields. They are unmounted when the dialog closes. */
	children: ReactNode;
}

/**
 * A dialog holding one form, with pending state and error message handled.
 * Once something was typed, a tap outside, Escape or the close button asks
 * "Descartar alterações?" instead of throwing the form away, and so does the
 * browser when the page is left (closing the tab); "Cancelar" is an explicit
 * choice and closes at once. The browser's "back" closes the dialog and stays on
 * the page, with the browser's own question first when something was typed; while
 * saving it does nothing, as the X. A second submit while the first is
 * running is ignored.
 *
 * Fields with a problem get their message under them, all at once, and the
 * focus goes to the first; the handler runs only when there is none. The
 * message of a refused save stays until the next answer or the next change
 * (`useRefusal`). Once closing, the dialog takes no more taps: a second one
 * during the closing animation would press a button that is going away.
 */
export function FormDialog({
	open,
	onOpenChange,
	title,
	description,
	submitLabel = "Salvar",
	pendingLabel = "Salvando…",
	failureMessage = "Não foi possível salvar. Tente de novo.",
	hideSubmit = false,
	cancelLabel = "Cancelar",
	exits = [],
	check,
	disposable = false,
	destructive = false,
	contentProps,
	onBack,
	onSubmit,
	children,
}: FormDialogProps) {
	const router = useRouter();
	const { handlers: returnFocus } = useReturnFocus();
	useToastsAway(open);
	const [pending, setPending] = useState(false);
	/** Set synchronously: two taps in the same tick must not submit twice. */
	const submitting = useRef(false);
	const formRef = useRef<HTMLFormElement>(null);
	const refusal = useRefusal(formRef);
	const [dirty, setDirty] = useState(false);
	const [askingDiscard, setAskingDiscard] = useState(false);
	// Off while saving: what the handler does next (often leaving) is wanted.
	const releaseGuard = useDirtyGuard(open && dirty, { paused: pending });
	/** Where an exit leads once the form was closed (or its discard confirmed). */
	const afterClose = useRef<(() => void) | null>(null);

	function close() {
		refusal.clear();
		// Whoever opened it may navigate at once (`?new=true` leaves the address):
		// the form is over, and nobody must be asked about it again.
		releaseGuard();
		setDirty(false);
		setAskingDiscard(false);
		onOpenChange(false);
		afterClose.current?.();
		afterClose.current = null;
	}

	function keepEditing() {
		afterClose.current = null;
		setAskingDiscard(false);
	}

	/** An exit closes the form like Escape does: it asks first when dirty. */
	function leaveTo(onLeave: () => void) {
		if (pending) return;
		afterClose.current = onLeave;
		if (dirty) return setAskingDiscard(true);
		close();
	}

	/** Radix asks to close on Escape, a tap outside and the close button. */
	function changeOpen(next: boolean) {
		if (pending) return;
		if (next) return onOpenChange(true);
		if (dirty) return setAskingDiscard(true);
		close();
	}

	/** The browser's "back"; answers whether the dialog closed. */
	function goBack(): boolean {
		if (submitting.current) return false;
		if (onBack) return onBack();
		if (askingDiscard) {
			// Already asked: "back" leaves the question, not the form.
			keepEditing();
			return false;
		}
		if (dirty && !confirmDiscard()) return false;
		close();
		return true;
	}
	useBackToClose(open, goBack, () => {
		// The browser already asked. One with a "back" of its own is not of the page.
		if (!submitting.current && !onBack) close();
	});

	async function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		// A dialog nested in this one bubbles its submit up to here.
		if (event.target !== event.currentTarget) return;
		if (submitting.current) return;
		const form = new FormData(event.currentTarget);
		if (refusal.refuseInvalid(check?.(form))) return;
		submitting.current = true;
		setPending(true);
		try {
			const outcome = await onSubmit(form);
			if (outcome === "done") close();
			else if (outcome === "stay") refusal.clear();
			else refusal.refuse(outcome);
		} catch (error) {
			refusal.refuse({ error: failureText(error, failureMessage) });
		} finally {
			submitting.current = false;
			setPending(false);
		}
	}

	function handleChange(event: FormEvent<HTMLFormElement>) {
		if (!disposable) setDirty(true);
		refusal.edited(event.target);
	}

	async function reload() {
		await router.invalidate({ sync: true });
		close();
	}

	return (
		<Dialog open={open} onOpenChange={changeOpen}>
			<DialogContent
				// Narrow screens: the margins also clear the notch in landscape. The
				// fields scroll; the buttons stay in sight below them (a phone held
				// sideways, or a long form at 360×640, would push them off screen).
				className="flex max-h-[90dvh] max-w-[calc(100%-2rem-env(safe-area-inset-left)-env(safe-area-inset-right))] flex-col gap-0 overflow-hidden p-0"
				showCloseButton={false}
				inert={!open}
				{...contentProps}
				onCloseAutoFocus={returnFocus.onCloseAutoFocus}
				onOpenAutoFocus={(event) => {
					returnFocus.onOpenAutoFocus(event);
					event.preventDefault();
					if (event.target instanceof HTMLElement) focusDialogStart(event.target);
				}}
				// Escape in a picker with its list open folds the list, not the dialog
				// (Radix hears Escape first, in the capture phase: lib/open-combobox.ts).
				onEscapeKeyDown={(event) => {
					if (isOpenCombobox(event)) event.preventDefault();
				}}
				// No description: say so, instead of pointing at an empty element.
				{...(description ? {} : { "aria-describedby": undefined })}
			>
				{/* With "Fechar" in the footer the X would be a second "Fechar". */}
				<CloseButton redundant={cancelLabel === "Fechar"} />
				<form
					ref={formRef}
					method="post"
					noValidate
					className="flex min-h-0 flex-1 flex-col"
					onSubmit={handleSubmit}
					onChange={handleChange}
				>
					{/* The title stays put above the fields, and the close button over it
					    never sits on text scrolling by. */}
					<DialogHeader className="shrink-0 px-6 pt-6 pr-14 pb-2 sm:pr-12">
						<DialogTitle className="break-words">{title}</DialogTitle>
					</DialogHeader>
					<div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 pt-2 pb-4">
						{description ? (
							<DialogDescription className="break-words">
								{description}
							</DialogDescription>
						) : null}
						<FieldErrorsProvider value={refusal.fieldErrors}>
							<LeaveForm value={leaveTo}>{children}</LeaveForm>
						</FieldErrorsProvider>
						{exits.length > 0 && !askingDiscard ? (
							<div className="flex flex-wrap gap-2 border-t pt-4">
								{exits.map((exit) => (
									<Button
										key={exit.label}
										type="button"
										variant="outline"
										size="sm"
										disabled={pending}
										onClick={() => leaveTo(exit.onLeave)}
									>
										{exit.label}
									</Button>
								))}
							</div>
						) : null}
					</div>
					<div className="flex shrink-0 flex-col gap-3 border-t px-6 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-6">
						<FormRefusal refusal={refusal} pending={pending} onReload={reload} />
						{askingDiscard ? (
							<DiscardQuestion onKeep={keepEditing} onDiscard={close} />
						) : (
							<DialogFooter className={`flex-row flex-wrap justify-end ${WHOLE_LINES}`}>
								<Button
									type="button"
									variant="outline"
									disabled={pending}
									onClick={close}
									{...{ [SAFE_ACTION_ATTRIBUTE]: "" }}
								>
									{cancelLabel}
								</Button>
								{hideSubmit ? null : (
									// Not `disabled`: that would drop the focus to the page while it
									// saves. A second submit is ignored above.
									<Button
										type="submit"
										variant={destructive ? "destructive" : "default"}
										aria-disabled={pending}
										className="aria-disabled:opacity-50"
									>
										{pending ? pendingLabel : submitLabel}
									</Button>
								)}
							</DialogFooter>
						)}
					</div>
				</form>
			</DialogContent>
		</Dialog>
	);
}

/**
 * The dialog's close button, named in Portuguese (the generated component
 * says "Close" and takes no label; it is switched off above). 44 px to tap on
 * a phone, smaller on wide screens. `redundant`: the footer already has a
 * "Fechar"; the X stays for the mouse and the finger but out of Tab and of
 * screen readers, so the dialog has one control with that name.
 */
function CloseButton({ redundant }: { redundant: boolean }) {
	return (
		<DialogClose
			{...(redundant ? { tabIndex: -1, "aria-hidden": true } : {})}
			className="absolute top-2 right-2 z-10 flex size-11 items-center justify-center rounded-md opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:outline-hidden sm:top-3 sm:right-3 sm:size-9 [&_svg]:size-4"
		>
			<X aria-hidden="true" />
			{redundant ? null : <span className="sr-only">Fechar</span>}
		</DialogClose>
	);
}

/** Below 360 px of dialog the buttons may not fit on a line: each then fills its own. */
const WHOLE_LINES = "max-[24rem]:[&>button]:grow";

function DiscardQuestion({
	onKeep,
	onDiscard,
}: {
	onKeep: () => void;
	onDiscard: () => void;
}) {
	return (
		<div
			role="alertdialog"
			aria-label="Descartar alterações?"
			className="flex flex-col gap-3 rounded-md border border-amber-500/50 p-3"
		>
			<p className="text-sm font-medium">Descartar alterações?</p>
			<DialogFooter>
				<Button type="button" variant="outline" onClick={onKeep} autoFocus>
					Continuar editando
				</Button>
				<Button type="button" variant="destructive" onClick={onDiscard}>
					Descartar
				</Button>
			</DialogFooter>
		</div>
	);
}
