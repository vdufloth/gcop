import { type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "./ui/button.tsx";
import { Input } from "./ui/input.tsx";

/** How long typing must pause before the search runs. */
const SEARCH_DELAY_MS = 250;

interface SearchState<Item> {
	query: string;
	setQuery: (query: string) => void;
	/** Null until the first answer arrives. */
	results: Item[] | null;
	failed: boolean;
}

/**
 * Runs `search` a moment after the typing stops and keeps only the answer to
 * the latest query, so a slow early request never overwrites a newer one.
 */
function useDelayedSearch<Item>(
	search: (query: string) => Promise<Item[]>,
): SearchState<Item> {
	const [query, setQuery] = useState("");
	const [results, setResults] = useState<Item[] | null>(null);
	const [failed, setFailed] = useState(false);
	const searchRef = useRef(search);
	searchRef.current = search;

	useEffect(() => {
		let current = true;
		const timer = setTimeout(
			async () => {
				try {
					const found = await searchRef.current(query);
					if (current) setResults(found);
					if (current) setFailed(false);
				} catch {
					if (current) setFailed(true);
				}
			},
			query === "" ? 0 : SEARCH_DELAY_MS,
		);
		return () => {
			current = false;
			clearTimeout(timer);
		};
	}, [query]);

	return { query, setQuery, results, failed };
}

interface SearchPickerProps<Item> {
	/** Id of the search field, for its label. */
	id: string;
	placeholder: string;
	selected: Item | null;
	onSelect: (item: Item | null) => void;
	/** Finds the items for what was typed; "" asks for the first ones. */
	search: (query: string) => Promise<Item[]>;
	itemKey: (item: Item) => string;
	/** One line (or a small block) describing the item, in the list and once chosen. */
	renderItem: (item: Item) => ReactNode;
	emptyText: string;
	/** Shown under the results, e.g. a "create new" button; gets what was typed. */
	footer?: (query: string) => ReactNode;
}

/**
 * Search-as-you-type picker: a field, the matching items under it and, once
 * one is chosen, the item with a "Trocar" button. The list is inline (no
 * popover), which behaves well inside dialogs on phones.
 *
 * Example: `<SearchPicker id="patient" placeholder="Buscar paciente" selected={patient}
 * onSelect={setPatient} search={findByName} itemKey={(p) => p.id}
 * renderItem={(p) => p.name} emptyText="Nenhum paciente encontrado." />`.
 */
export function SearchPicker<Item>(props: SearchPickerProps<Item>) {
	const { selected, onSelect, renderItem } = props;
	if (selected === null) return <SearchPickerList {...props} />;
	return (
		<div className="flex items-center justify-between gap-3 rounded-md border px-3 py-2">
			<div className="min-w-0 text-sm">{renderItem(selected)}</div>
			<Button type="button" variant="outline" size="sm" onClick={() => onSelect(null)}>
				Trocar
			</Button>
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
	footer,
}: SearchPickerProps<Item>) {
	const { query, setQuery, results, failed } = useDelayedSearch(search);
	return (
		<div className="flex flex-col gap-2">
			<Input
				id={id}
				type="search"
				value={query}
				onChange={(event) => setQuery(event.currentTarget.value)}
				// Enter here must not submit the form the picker sits in.
				onKeyDown={(event) => {
					if (event.key === "Enter") event.preventDefault();
				}}
				placeholder={placeholder}
				maxLength={120}
				autoComplete="off"
			/>
			{failed ? (
				<p role="alert" className="text-sm text-destructive">
					Não foi possível buscar. Tente de novo.
				</p>
			) : null}
			{results === null ? null : results.length === 0 ? (
				<p className="text-sm text-muted-foreground">{emptyText}</p>
			) : (
				<ul className="max-h-56 divide-y overflow-y-auto rounded-md border">
					{results.map((item) => (
						<li key={itemKey(item)}>
							<button
								type="button"
								className="block min-h-11 w-full px-3 py-2 text-left text-sm hover:bg-accent"
								onClick={() => onSelect(item)}
							>
								{renderItem(item)}
							</button>
						</li>
					))}
				</ul>
			)}
			{footer?.(query)}
		</div>
	);
}
