import { type ExternalToast, toast as sonner } from "sonner";

/*
 * The app's short notices ("Recebimento registrado."). They sit at the bottom
 * of the screen, where a dialog has its buttons and a sheet its last items, and
 * behind an open dialog nothing of them can be pressed. So while a dialog or a
 * sheet is open none is shown: what still matters waits and comes back, with its
 * whole time, when the last one closes.
 */

type Kind = "success" | "error" | "warning";
interface Options extends Pick<ExternalToast, "duration"> {
	action?: { label: string; onClick: () => void };
	/** The record the action would change back: `toast.dismissUndo(id)` takes it away. */
	undoes?: string;
}

interface Notice {
	kind: Kind;
	message: string;
	options: Options;
}

/** With something to press ("Desfazer") a notice stays longer than the usual 4 s. */
export const ACTION_MS = 8000;

/** Every id handed out or given to the library: none is ever used twice. */
let ids = 0;
/** Open dialogs and sheets. */
let covers = 0;
let returning: ReturnType<typeof setTimeout> | undefined;
/** Shown and maybe still up, with the library's id. */
const shown = new Map<string, Notice & { shownAs: string }>();
/** Waiting for the last dialog to close. */
const waiting = new Map<string, Notice>();

function nextId(): string {
	ids += 1;
	return `notice-${ids}`;
}

function show(id: string, notice: Notice): void {
	// Another id each time: the library mixes up one that is still leaving.
	const shownAs = nextId();
	shown.set(id, { ...notice, shownAs });
	const { kind, message, options } = notice;
	const { action, duration = action && ACTION_MS } = options;
	const onClick = () => {
		// Used: a dialog it opens (signing in again) must not bring it back.
		shown.delete(id);
		action?.onClick();
	};
	sonner[kind](message, {
		id: shownAs,
		...(duration === undefined ? {} : { duration }),
		...(action ? { action: { label: action.label, onClick } } : {}),
	});
}

function raise(kind: Kind, message: string, options: Options = {}): string {
	const id = nextId();
	const notice = { kind, message, options };
	if (covers > 0) waiting.set(id, notice);
	else show(id, notice);
	return id;
}

/**
 * The library draws a notice a moment after it is given one, and forgets a
 * dismissal that gets there first: the notice would stay, over the dialog.
 */
const DRAWN_MS = 10;

function takeOff(shownAs: string | number): void {
	setTimeout(() => sonner.dismiss(shownAs), DRAWN_MS);
}

function dismiss(id?: string): void {
	if (id === undefined) {
		waiting.clear();
		shown.clear();
		for (const { id: shownAs } of sonner.getToasts()) takeOff(shownAs);
		return;
	}
	waiting.delete(id);
	const notice = shown.get(id);
	if (notice) takeOff(notice.shownAs);
	shown.delete(id);
}

/**
 * Takes away every "Desfazer" of a record that changed or was deleted since:
 * pressed now, it would undo something else.
 */
function dismissUndo(record: string): void {
	for (const [id, { options }] of [...shown, ...waiting]) {
		if (options.undoes === record) dismiss(id);
	}
}

/** Whether a notice taken off the screen has to come back: a plain "saved" was read. */
function stillMatters({ kind, options }: Notice): boolean {
	return kind !== "success" || options.action !== undefined;
}

function putAway(): void {
	const up = new Set(sonner.getToasts().map((toast) => toast.id));
	for (const [id, { shownAs, ...notice }] of shown) {
		if (!up.has(shownAs)) continue;
		if (stillMatters(notice)) waiting.set(id, notice);
		takeOff(shownAs);
	}
	shown.clear();
}

function bringBack(): void {
	const back = [...waiting];
	waiting.clear();
	for (const [id, notice] of back) show(id, notice);
}

/**
 * Takes the notices off the screen until the function it answers is called
 * (once). Several may be open at a time: the last one brings them back.
 *
 * Example: `useEffect(() => (open ? coverToasts() : undefined), [open])`.
 */
export function coverToasts(): () => void {
	covers += 1;
	clearTimeout(returning);
	putAway();
	let covering = true;
	return () => {
		if (!covering) return;
		covering = false;
		covers -= 1;
		// Not at once: one dialog giving way to another must not flash them.
		if (covers === 0) returning = setTimeout(bringBack);
	};
}

/**
 * Says something in a notice; answers its id, for `toast.dismiss(id)`. Use this,
 * never `sonner` directly.
 *
 * Example: `toast.success("Nota excluída.", { action: { label: "Desfazer", onClick: undo } })`.
 */
export const toast = {
	success: (message: string, options?: Options) => raise("success", message, options),
	error: (message: string, options?: Options) => raise("error", message, options),
	warning: (message: string, options?: Options) => raise("warning", message, options),
	dismiss,
	dismissUndo,
};
