import {
	type KeyboardEvent,
	type ReactNode,
	type RefObject,
	useEffect,
	useRef,
	useState,
} from "react";
import { failureText, SESSION_ENDED_SEARCHING } from "../lib/session-gate.ts";
import { FieldErrorText, useFieldAria, useFieldError } from "./form-field.tsx";
import { Button } from "./ui/button.tsx";
import { Input } from "./ui/input.tsx";
import { FOCUS_HOME } from "./use-return-focus.ts";

/** How long typing must pause before the search runs. */
const SEARCH_DELAY_MS = 250;

const SEARCH_FAILED = "Não foi possível buscar. Tente de novo.";

interface SearchState<Item> {
	query: string;
	setQuery: (query: string) => void;
	/** Null until the first answer arrives. */
	results: Item[] | null;
	/** Why the last search did not answer, or null. */
	failure: string | null;
	/** Searches again for what is typed, because the person asked. */
	retry: () => void;
}

/** `asked`: the person pressed for it, instead of only typing. */
type Search<Item> = (query: string, asked: boolean) => Promise<Item[]>;

/**
 * Runs `search` a moment after the typing stops and keeps only the answer to
 * the latest query, so a slow early request never overwrites a newer one. A
 * search that fails takes the list away: it answered something else.
 */
function useDelayedSearch<Item>(search: Search<Item>): SearchState<Item> {
	const [query, setQuery] = useState("");
	const [results, setResults] = useState<Item[] | null>(null);
	const [failure, setFailure] = useState<string | null>(null);
	/** Grows with each "Tentar de novo". */
	const [retries, setRetries] = useState(0);
	const answeredRetries = useRef(0);
	const searchRef = useRef(search);
	searchRef.current = search;

	useEffect(() => {
		let current = true;
		const asked = retries !== answeredRetries.current;
		answeredRetries.current = retries;
		const timer = setTimeout(
			async () => {
				try {
					const found = await searchRef.current(query, asked);
					if (!current) return;
					setResults(found);
					setFailure(null);
				} catch (error) {
					if (!current) return;
					setResults(null);
					setFailure(failureText(error, SEARCH_FAILED, SESSION_ENDED_SEARCHING));
				}
			},
			query === "" || asked ? 0 : SEARCH_DELAY_MS,
		);
		return () => {
			current = false;
			clearTimeout(timer);
		};
	}, [query, retries]);

	const retry = () => setRetries((count) => count + 1);
	return { query, setQuery, results, failure, retry };
}

interface SearchPickerProps<Item> {
	/** Id of the search field, for its label. */
	id: string;
	placeholder: string;
	selected: Item | null;
	onSelect: (item: Item | null) => void;
	/**
	 * Finds the items for what was typed; "" asks for the first ones. With the
	 * session over, only one the person `asked` for should ask to sign in again
	 * once they declined it (`signInUnlessDeclined`).
	 */
	search: Search<Item>;
	itemKey: (item: Item) => string;
	/** One line (or a small block) describing the item, in the list and once chosen. */
	renderItem: (item: Item) => ReactNode;
	emptyText: string;
	/**
	 * The form cannot be saved without a choice: what to say then, right under
	 * the search field (its `FormField` takes `errorInside`).
	 */
	missingText?: string;
	/** Shown under the results, e.g. a "create new" button; gets what was typed. */
	footer?: (query: string) => ReactNode;
}

/**
 * Search-as-you-type picker: a field, the matching items under it and, once
 * one is chosen, the item with a "Trocar" button. The list is inline (no
 * popover), which behaves well inside dialogs on phones.
 *
 * It is an ARIA combobox: the field keeps the focus, the arrows move through
 * the items (`aria-activedescendant`), Enter chooses, Escape folds the list
 * (and only a second Escape reaches the dialog around it). Choosing moves the
 * focus to "Trocar", and "Trocar" back to the field.
 *
 * Example: `<SearchPicker id="patient" placeholder="Buscar paciente" selected={patient}
 * onSelect={setPatient} search={findByName} itemKey={(p) => p.id}
 * renderItem={(p) => p.name} emptyText="Nenhum paciente encontrado." />`.
 */
export function SearchPicker<Item>(props: SearchPickerProps<Item>) {
	const { id, selected, onSelect, renderItem } = props;
	const { clear } = useFieldError(id);
	/** Where focus goes once the picker switched between its two faces. */
	const focusNext = useRef<"change" | "search" | null>(null);
	const changeButton = useRef<HTMLButtonElement>(null);
	const field = useRef<HTMLInputElement>(null);

	useEffect(() => {
		if (focusNext.current === "change") changeButton.current?.focus();
		if (focusNext.current === "search") field.current?.focus();
		focusNext.current = null;
	});

	return (
		// A dialog opened from here ("Cadastrar novo paciente") gives the focus back
		// to whichever face is shown by then.
		<div {...FOCUS_HOME}>
			{selected === null ? (
				<SearchPickerList
					{...props}
					field={field}
					onSelect={(item) => {
						focusNext.current = "change";
						clear();
						onSelect(item);
					}}
				/>
			) : (
				<div className="flex items-center justify-between gap-3 rounded-md border px-3 py-2">
					<div className="min-w-0 text-sm">{renderItem(selected)}</div>
					<Button
						ref={changeButton}
						type="button"
						variant="outline"
						size="sm"
						onClick={() => {
							focusNext.current = "search";
							onSelect(null);
						}}
					>
						Trocar
					</Button>
				</div>
			)}
		</div>
	);
}

function SearchPickerList<Item>({
	id,
	placeholder,
	onSelect,
	search,
	itemKey,
	renderItem,
	emptyText,
	missingText = "",
	footer,
	field,
}: SearchPickerProps<Item> & { field: RefObject<HTMLInputElement | null> }) {
	const { query, setQuery, results, failure, retry } = useDelayedSearch(search);
	/** The item the arrows are on; -1: none. */
	const [active, setActive] = useState(-1);
	/** Escape folds the list until something else is typed. */
	const [folded, setFolded] = useState(false);
	const listId = `${id}-options`;
	const optionId = (index: number) => `${id}-option-${index}`;
	const items = results ?? [];
	const expanded = !folded && items.length > 0;

	// A new answer: the arrows start over.
	const [answered, setAnswered] = useState(results);
	if (answered !== results) {
		setAnswered(results);
		setActive(-1);
	}

	useEffect(() => {
		if (active < 0) return;
		document.getElementById(optionId(active))?.scrollIntoView({ block: "nearest" });
	});

	// The list is only here while nothing is chosen (lib/field-problems.ts).
	useEffect(() => {
		field.current?.setCustomValidity(missingText);
	}, [field, missingText]);

	function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
		const last = items.length - 1;
		if (event.key === "ArrowDown" || event.key === "ArrowUp") {
			if (last < 0) return;
			event.preventDefault();
			setFolded(false);
			const step = event.key === "ArrowDown" ? 1 : -1;
			if (!expanded) setActive(step === 1 ? 0 : last);
			else setActive((current) => Math.min(Math.max(current + step, 0), last));
		} else if (event.key === "Enter") {
			// Enter here never submits the form the picker sits in.
			event.preventDefault();
			const item = expanded && active >= 0 ? items[active] : undefined;
			if (item !== undefined) onSelect(item);
		} else if (event.key === "Escape" && expanded) {
			// The dialog around lets this one go (`isOpenCombobox`, lib/open-combobox.ts).
			event.preventDefault();
			setFolded(true);
			setActive(-1);
		}
	}

	return (
		<div className="flex flex-col gap-2">
			<Input
				ref={field}
				id={id}
				{...useFieldAria({ id })}
				type="search"
				role="combobox"
				aria-expanded={expanded}
				aria-controls={listId}
				aria-autocomplete="list"
				aria-activedescendant={expanded && active >= 0 ? optionId(active) : undefined}
				value={query}
				onChange={(event) => {
					setFolded(false);
					setQuery(event.currentTarget.value);
				}}
				onKeyDown={onKeyDown}
				placeholder={placeholder}
				maxLength={120}
				autoComplete="off"
			/>
			<FieldErrorText id={id} />
			{failure ? (
				<div className="flex flex-wrap items-center gap-x-3 gap-y-1">
					<p role="alert" className="text-sm text-destructive">
						{failure}
					</p>
					<Button type="button" size="sm" variant="outline" onClick={retry}>
						Tentar de novo
					</Button>
				</div>
			) : null}
			{results !== null && results.length === 0 ? (
				<p role="status" className="text-sm text-muted-foreground">
					{emptyText}
				</p>
			) : null}
			<div
				id={listId}
				role="listbox"
				aria-label="Resultados"
				hidden={!expanded}
				className="max-h-56 divide-y overflow-y-auto rounded-md border"
			>
				{items.map((item, index) => (
					// The keyboard stays in the field (the arrows and Enter above); a
					// tap or a click chooses here.
					// biome-ignore lint/a11y/useKeyWithClickEvents: combobox option, see above
					<div
						key={itemKey(item)}
						id={optionId(index)}
						role="option"
						tabIndex={-1}
						aria-selected={index === active}
						className="block min-h-11 w-full cursor-pointer px-3 py-2 text-left text-sm hover:bg-accent aria-selected:bg-accent aria-selected:outline-2 aria-selected:-outline-offset-2 aria-selected:outline-ring"
						// Keep the focus in the field while the pointer is down.
						onMouseDown={(event) => event.preventDefault()}
						onClick={() => onSelect(item)}
					>
						{renderItem(item)}
					</div>
				))}
			</div>
			{footer?.(query)}
		</div>
	);
}
