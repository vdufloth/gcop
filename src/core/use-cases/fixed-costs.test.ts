import { beforeEach, describe, expect, it } from "vitest";
import { createTestApp, type TestApp } from "../../test-support/test-app.ts";
import { newId } from "../domain/id.ts";
import type { ClinicContext } from "./context.ts";
import {
	type CreateFixedCostInput,
	createFixedCost,
	deleteFixedCost,
	endFixedCost,
	type FixedCostRow,
	listFixedCosts,
	setFixedCostMonth,
	type UpdateFixedCostInput,
	updateFixedCost,
} from "./fixed-costs.ts";
import { CHANGED_ELSEWHERE } from "./shared.ts";

let app: TestApp;
let context: ClinicContext;
let other: ClinicContext;

// TEST_NOW is 15/03/2027: the current month is 2027-03.
beforeEach(async () => {
	app = createTestApp();
	context = await app.seedClinic("exemplo", "user-1");
	other = await app.seedClinic("outra", "user-2");
});

const rent: CreateFixedCostInput = {
	description: "Aluguel Exemplo",
	category: "Imóvel",
	defaultCents: 250_000,
	activeFrom: "2027-01",
	activeUntil: null,
};

async function create(fields: Partial<CreateFixedCostInput> = {}): Promise<string> {
	const { id } = await createFixedCost(app.repos, context, { ...rent, ...fields });
	return id;
}

async function rowOf(id: string, year = 2027): Promise<FixedCostRow> {
	const { items } = await listFixedCosts(app.repos, context, { year });
	const row = items.find((item) => item.id === id);
	if (!row) throw new Error(`Fixed cost ${id} is not in the list of ${year}`);
	return row;
}

const amounts = (row: FixedCostRow): number[] =>
	row.cells.map((cell) => cell.amountCents);

describe("listFixedCosts", () => {
	it("gives the grid of the year with totals per item and per month", async () => {
		const rentId = await create();
		const phoneId = await create({
			description: "Telefone",
			category: null,
			defaultCents: 10_000,
			activeFrom: "2027-03",
			activeUntil: "2027-04",
		});
		await setFixedCostMonth(app.repos, context, {
			id: rentId,
			month: "2027-02",
			amountCents: 260_000,
		});

		const year = await listFixedCosts(app.repos, context, { year: 2027 });

		expect(year.months[0]).toBe("2027-01");
		expect(year.months).toHaveLength(12);
		expect(year.currentMonth).toBe("2027-03");
		// With category first, then the ones without.
		expect(year.items.map((item) => item.id)).toEqual([rentId, phoneId]);
		const [rentRow, phoneRow] = year.items as [FixedCostRow, FixedCostRow];
		expect(rentRow.cells[1]).toEqual({ amountCents: 260_000, source: "override" });
		expect(rentRow.cells[2]).toEqual({ amountCents: 250_000, source: "default" });
		expect(rentRow.totalCents).toBe(11 * 250_000 + 260_000);
		expect(amounts(phoneRow)).toEqual([0, 0, 10_000, 10_000, 0, 0, 0, 0, 0, 0, 0, 0]);
		expect(phoneRow.cells[0]?.source).toBe("none");
		expect(year.monthTotals.slice(0, 5)).toEqual([
			250_000, 260_000, 260_000, 260_000, 250_000,
		]);
		expect(year.totalCents).toBe(rentRow.totalCents + 20_000);
		expect(year.totalCents).toBe(year.monthTotals.reduce((sum, each) => sum + each, 0));
		expect(year.categories).toEqual(["Imóvel"]);
	});

	it("defaults to the clinic's current year", async () => {
		expect((await listFixedCosts(app.repos, context)).year).toBe(2027);
	});

	it("marks the items whose period is outside the year", async () => {
		const id = await create({ activeUntil: "2027-06" });
		expect((await rowOf(id, 2027)).inYear).toBe(true);
		const next = await rowOf(id, 2028);
		expect(next.inYear).toBe(false);
		expect(next.totalCents).toBe(0);
		await setFixedCostMonth(app.repos, context, {
			id,
			month: "2028-02",
			amountCents: 100,
		});
		expect((await rowOf(id, 2028)).inYear).toBe(true);
	});

	it("refuses a year outside 2000–2099", async () => {
		await expect(listFixedCosts(app.repos, context, { year: 1999 })).rejects.toThrow(
			"Ano inválido.",
		);
	});
});

describe("createFixedCost", () => {
	it("stores an item without standard amount, category or last month", async () => {
		const id = await create({
			category: "  ",
			defaultCents: null,
			activeUntil: undefined,
		});
		expect(await rowOf(id)).toMatchObject({
			description: "Aluguel Exemplo",
			category: null,
			defaultCents: null,
			activeFrom: "2027-01",
			activeUntil: null,
			version: 1,
			totalCents: 0,
			// No standard amount and nothing typed: not a row of dashes.
			inYear: false,
			hasHistory: false,
		});
	});

	it("requires the first month, so a new item never reaches back before it", async () => {
		for (const activeFrom of ["", null, undefined]) {
			await expect(
				create({ activeFrom: activeFrom as unknown as string }),
			).rejects.toThrow();
		}
		await expect(create({ activeFrom: "" })).rejects.toThrow(
			"Informe o mês em que o custo começa a contar.",
		);
	});

	it("writes once when the same id is sent twice", async () => {
		const id = newId();
		await create({ id });
		await create({ id, description: "Outro nome" });
		const { items } = await listFixedCosts(app.repos, context);
		expect(items.map((item) => item.description)).toEqual(["Aluguel Exemplo"]);
	});

	it("refuses an id that belongs to another clinic", async () => {
		const id = await create();
		await expect(createFixedCost(app.repos, other, { ...rent, id })).rejects.toThrow(
			"Este custo fixo já foi gravado.",
		);
		expect((await listFixedCosts(app.repos, other)).items).toEqual([]);
	});

	it("validates description, amount and period", async () => {
		await expect(create({ description: " " })).rejects.toThrow("Informe a descrição.");
		await expect(create({ defaultCents: -1 })).rejects.toThrow(
			"O valor não pode ser negativo.",
		);
		await expect(create({ defaultCents: 10.5 })).rejects.toThrow("Valor inválido.");
		await expect(create({ activeFrom: "2027-13" })).rejects.toThrow("Mês inválido.");
		await expect(create({ activeFrom: "1999-12" })).rejects.toThrow("Mês inválido.");
		await expect(
			create({ activeFrom: "2027-05", activeUntil: "2027-04" }),
		).rejects.toThrow(
			"O último mês (abril de 2027) não pode ser anterior ao primeiro (maio de 2027).",
		);
		expect((await listFixedCosts(app.repos, context)).items).toEqual([]);
	});
});

describe("updateFixedCost", () => {
	const edit = (id: string, fields: Partial<UpdateFixedCostInput>) =>
		updateFixedCost(app.repos, context, { ...rent, id, version: 1, ...fields });

	/** Every item of the clinic with this description, oldest period first. */
	async function rowsNamed(description: string, year = 2027): Promise<FixedCostRow[]> {
		const { items } = await listFixedCosts(app.repos, context, { year });
		return items.filter((item) => item.description === description);
	}

	it("edits an item without history in place", async () => {
		const id = await create({ activeFrom: "2027-03" });
		const outcome = await edit(id, {
			description: "Aluguel novo",
			defaultCents: 300_000,
			activeFrom: "2027-04",
		});
		expect(outcome).toEqual({ status: "saved" });
		const row = await rowOf(id);
		expect(row).toMatchObject({ description: "Aluguel novo", version: 2 });
		expect(amounts(row).slice(0, 5)).toEqual([0, 0, 0, 300_000, 300_000]);
	});

	it("applies description and category in place, past months included", async () => {
		const id = await create();
		expect(
			await edit(id, { description: "Aluguel da sala", category: "Sala" }),
		).toEqual({ status: "saved" });
		const row = await rowOf(id);
		expect(row).toMatchObject({ description: "Aluguel da sala", category: "Sala" });
		expect(amounts(row).slice(0, 3)).toEqual([250_000, 250_000, 250_000]);
		expect(await rowsNamed("Aluguel da sala")).toHaveLength(1);
	});

	/*
	 * The rule: a new standard amount on an item that already counted in past
	 * months starts at a month ("a partir de", the current one by default) and
	 * leaves every month before it as it was.
	 */
	it("gives a new amount to an item with history from the current month on", async () => {
		const id = await create();
		for (const month of ["2027-02", "2027-03", "2027-08"]) {
			await setFixedCostMonth(app.repos, context, { id, month, amountCents: 111 });
		}

		expect(await edit(id, { defaultCents: 300_000 })).toEqual({ status: "saved" });

		const [before, after] = (await rowsNamed("Aluguel Exemplo")) as [
			FixedCostRow,
			FixedCostRow,
		];
		expect(before).toMatchObject({
			id,
			defaultCents: 250_000,
			activeFrom: "2027-01",
			activeUntil: "2027-02",
			version: 2,
		});
		expect(after).toMatchObject({
			category: "Imóvel",
			defaultCents: 300_000,
			activeFrom: "2027-03",
			activeUntil: null,
			version: 1,
		});
		// January and February as they were; the typed months follow their item.
		expect(amounts(before).slice(0, 4)).toEqual([250_000, 111, 0, 0]);
		expect(amounts(after).slice(0, 4)).toEqual([0, 0, 111, 300_000]);
		expect(after.cells[7]).toEqual({ amountCents: 111, source: "override" });
		const year = await listFixedCosts(app.repos, context, { year: 2027 });
		expect(year.monthTotals.slice(0, 4)).toEqual([250_000, 111, 111, 300_000]);
	});

	it("starts the new amount at a future month when asked", async () => {
		const id = await create({ activeUntil: "2027-12" });
		await edit(id, {
			defaultCents: 300_000,
			activeUntil: "2027-12",
			fromMonth: "2027-06",
		});
		const [before, after] = (await rowsNamed("Aluguel Exemplo")) as [
			FixedCostRow,
			FixedCostRow,
		];
		expect(before.activeUntil).toBe("2027-05");
		expect(after).toMatchObject({ activeFrom: "2027-06", activeUntil: "2027-12" });
		expect(amounts(before).slice(3, 6)).toEqual([250_000, 250_000, 0]);
		expect(amounts(after).slice(3, 6)).toEqual([0, 0, 300_000]);
	});

	it("asks before a new amount reaches back into past months, and writes nothing", async () => {
		const id = await create();
		const asked = await edit(id, { defaultCents: 300_000, fromMonth: "2027-02" });
		expect(asked).toEqual({ status: "confirm", pastMonths: 1, pastTypedAmounts: 0 });
		expect(await rowOf(id)).toMatchObject({ defaultCents: 250_000, version: 1 });
		expect(await rowsNamed("Aluguel Exemplo")).toHaveLength(1);

		const confirmed = await edit(id, {
			defaultCents: 300_000,
			fromMonth: "2027-02",
			confirmPastMonths: true,
		});
		expect(confirmed).toEqual({ status: "saved" });
		const year = await listFixedCosts(app.repos, context, { year: 2027 });
		expect(year.monthTotals.slice(0, 3)).toEqual([250_000, 300_000, 300_000]);
	});

	it("changes the whole item, after confirmation, when the new amount starts with it", async () => {
		const id = await create();
		const fields = { defaultCents: 300_000, fromMonth: "2027-01" };
		expect(await edit(id, fields)).toEqual({
			status: "confirm",
			pastMonths: 2,
			pastTypedAmounts: 0,
		});
		await edit(id, { ...fields, confirmPastMonths: true });
		expect(await rowsNamed("Aluguel Exemplo")).toHaveLength(1);
		expect(amounts(await rowOf(id)).slice(0, 3)).toEqual([300_000, 300_000, 300_000]);
	});

	it("asks before a period change makes past months gain or lose the cost", async () => {
		const id = await create();
		expect(await edit(id, { activeFrom: "2027-02" })).toEqual({
			status: "confirm",
			pastMonths: 1,
			pastTypedAmounts: 0,
		});
		expect(await edit(id, { activeFrom: "2026-11" })).toEqual({
			status: "confirm",
			pastMonths: 2,
			pastTypedAmounts: 0,
		});
		expect((await rowOf(id)).activeFrom).toBe("2027-01");
		// A last month that only cuts the current month and later needs no question.
		expect(await edit(id, { activeUntil: "2027-02" })).toEqual({ status: "saved" });
		expect(amounts(await rowOf(id)).slice(0, 4)).toEqual([250_000, 250_000, 0, 0]);
	});

	it("refuses a new amount that would start after the item's last month", async () => {
		const id = await create();
		await expect(
			edit(id, { defaultCents: 1, activeUntil: "2027-04", fromMonth: "2027-06" }),
		).rejects.toThrow("depois do último mês do item");
	});

	it("refuses an edit made over an old copy", async () => {
		const id = await create();
		await edit(id, {});
		await expect(edit(id, { description: "Atrasado" })).rejects.toThrow(
			CHANGED_ELSEWHERE,
		);
		expect((await rowOf(id)).description).toBe("Aluguel Exemplo");
	});
});

describe("setFixedCostMonth", () => {
	it("types, replaces and clears the amount of a month", async () => {
		const id = await create();
		const set = (amountCents: number | null) =>
			setFixedCostMonth(app.repos, context, { id, month: "2027-03", amountCents });

		await set(40_000);
		await set(0);
		expect((await rowOf(id)).cells[2]).toEqual({ amountCents: 0, source: "override" });
		await set(null);
		expect((await rowOf(id)).cells[2]).toEqual({
			amountCents: 250_000,
			source: "default",
		});
		// Clearing what is not there is fine, and the item's version never moved.
		await set(null);
		expect((await rowOf(id)).version).toBe(1);
	});

	it("accepts an amount outside the active period", async () => {
		const id = await create({ activeFrom: "2027-03" });
		await setFixedCostMonth(app.repos, context, {
			id,
			month: "2027-01",
			amountCents: 5000,
		});
		expect(amounts(await rowOf(id)).slice(0, 3)).toEqual([5000, 0, 250_000]);
	});

	it("refuses negative amounts and malformed months", async () => {
		const id = await create();
		await expect(
			setFixedCostMonth(app.repos, context, { id, month: "2027-03", amountCents: -1 }),
		).rejects.toThrow("O valor não pode ser negativo.");
		await expect(
			setFixedCostMonth(app.repos, context, { id, month: "2027-3", amountCents: 1 }),
		).rejects.toThrow("Mês inválido.");
	});
});

describe("endFixedCost", () => {
	it("stops the item from a month on and drops what was typed from then", async () => {
		const id = await create();
		for (const month of ["2027-02", "2027-07", "2027-09", "2028-01"]) {
			await setFixedCostMonth(app.repos, context, { id, month, amountCents: 100 });
		}

		await endFixedCost(app.repos, context, { id, version: 1, fromMonth: "2027-07" });

		const row = await rowOf(id);
		expect(row).toMatchObject({ activeUntil: "2027-06", version: 2 });
		expect(amounts(row)).toEqual([
			250_000, 100, 250_000, 250_000, 250_000, 250_000, 0, 0, 0, 0, 0, 0,
		]);
		expect((await rowOf(id, 2028)).totalCents).toBe(0);
	});

	it("does not extend an item that is already ended", async () => {
		const id = await create();
		await endFixedCost(app.repos, context, { id, version: 1, fromMonth: "2027-07" });
		for (const fromMonth of ["2027-07", "2027-09", "2028-01"]) {
			await expect(
				endFixedCost(app.repos, context, { id, version: 2, fromMonth }),
			).rejects.toThrow("já está encerrado em junho de 2027");
		}
		expect(await rowOf(id)).toMatchObject({ activeUntil: "2027-06", version: 2 });
		// Ending it earlier is still fine.
		await endFixedCost(app.repos, context, { id, version: 2, fromMonth: "2027-05" });
		expect((await rowOf(id)).activeUntil).toBe("2027-04");
	});

	it("asks before ending from a past month, saying what changes, and writes nothing", async () => {
		const id = await create({ activeFrom: "2026-11" });
		for (const month of ["2026-12", "2027-02", "2027-05"]) {
			await setFixedCostMonth(app.repos, context, { id, month, amountCents: 100 });
		}
		const end = (confirmPastMonths?: boolean) =>
			endFixedCost(app.repos, context, {
				id,
				version: 1,
				fromMonth: "2027-01",
				confirmPastMonths,
			});

		// January and February lose the cost; February's typed amount goes with it.
		expect(await end()).toEqual({
			status: "confirm",
			pastMonths: 2,
			pastTypedAmounts: 1,
		});
		expect(await rowOf(id)).toMatchObject({ activeUntil: null, version: 1 });
		expect((await rowOf(id)).cells[1]).toEqual({
			amountCents: 100,
			source: "override",
		});

		expect(await end(true)).toEqual({ status: "saved" });
		expect(amounts(await rowOf(id))).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
		expect(amounts(await rowOf(id, 2026)).slice(10)).toEqual([250_000, 100]);
	});

	it("ends from the current month without asking", async () => {
		const id = await create();
		expect(
			await endFixedCost(app.repos, context, { id, version: 1, fromMonth: "2027-03" }),
		).toEqual({ status: "saved" });
	});

	it("refuses a month that is not after the first active month", async () => {
		const id = await create({ activeFrom: "2027-03" });
		await expect(
			endFixedCost(app.repos, context, { id, version: 1, fromMonth: "2027-03" }),
		).rejects.toThrow("Este custo começa em março de 2027");
		expect((await rowOf(id)).activeUntil).toBeNull();
	});

	it("writes nothing over an old copy", async () => {
		const id = await create();
		await setFixedCostMonth(app.repos, context, {
			id,
			month: "2027-08",
			amountCents: 100,
		});
		await updateFixedCost(app.repos, context, { ...rent, id, version: 1 });
		await expect(
			endFixedCost(app.repos, context, { id, version: 1, fromMonth: "2027-07" }),
		).rejects.toThrow(CHANGED_ELSEWHERE);
		const row = await rowOf(id);
		expect(row.activeUntil).toBeNull();
		expect(row.cells[7]).toEqual({ amountCents: 100, source: "override" });
	});
});

describe("deleteFixedCost", () => {
	it("removes an item that changes no past month, with its typed months", async () => {
		const id = await create({ activeFrom: "2027-03" });
		await setFixedCostMonth(app.repos, context, {
			id,
			month: "2027-05",
			amountCents: 100,
		});
		expect((await rowOf(id)).deletable).toBe(true);

		await deleteFixedCost(app.repos, context, { id });

		expect((await listFixedCosts(app.repos, context)).items).toEqual([]);
		expect(await app.repos.fixedCosts.list(context.clinic.id)).toEqual([]);
	});

	it("refuses an item that counted in a past month", async () => {
		const id = await create({ activeFrom: "2027-02" });
		expect((await rowOf(id)).deletable).toBe(false);
		await expect(deleteFixedCost(app.repos, context, { id })).rejects.toThrow(
			"não pode ser excluído",
		);
		expect((await rowOf(id)).description).toBe("Aluguel Exemplo");
	});

	it("refuses an item with an amount typed for a past month", async () => {
		const id = await create({ defaultCents: null, activeFrom: "2027-03" });
		await setFixedCostMonth(app.repos, context, {
			id,
			month: "2027-02",
			amountCents: 100,
		});
		await expect(deleteFixedCost(app.repos, context, { id })).rejects.toThrow(
			"não pode ser excluído",
		);
	});
});

describe("tenant isolation", () => {
	it("keeps the fixed costs of a clinic out of reach of another", async () => {
		const id = await create({ activeFrom: "2027-03" });
		const notFound = "Custo fixo não encontrado.";

		expect((await listFixedCosts(app.repos, other)).items).toEqual([]);
		await expect(
			updateFixedCost(app.repos, other, { ...rent, id, version: 1 }),
		).rejects.toThrow(notFound);
		await expect(
			setFixedCostMonth(app.repos, other, { id, month: "2027-03", amountCents: 1 }),
		).rejects.toThrow(notFound);
		await expect(
			endFixedCost(app.repos, other, { id, version: 1, fromMonth: "2027-07" }),
		).rejects.toThrow(notFound);
		await expect(deleteFixedCost(app.repos, other, { id })).rejects.toThrow(notFound);

		const row = await rowOf(id);
		expect(row).toMatchObject({ version: 1, activeUntil: null });
		expect(row.cells[2]).toEqual({ amountCents: 250_000, source: "default" });
	});

	it("does not let the repository touch another clinic's rows", async () => {
		const id = await create();
		await setFixedCostMonth(app.repos, context, {
			id,
			month: "2027-03",
			amountCents: 100,
		});
		const { fixedCosts } = app.repos;
		const otherId = other.clinic.id;

		expect(await fixedCosts.findById(otherId, id)).toBeNull();
		expect(await fixedCosts.update(otherId, id, { description: "x" }, 1)).toBe(false);
		await fixedCosts.deleteOverrides(otherId, id, {
			from: "2000-01",
			until: "2099-12",
		});
		await fixedCosts.delete(otherId, id);
		// A month amount cannot point to an item of another clinic (composite key).
		await expect(
			fixedCosts.insertOverride(otherId, {
				id: newId(),
				fixedCostId: id,
				month: "2027-04",
				amountCents: 1,
			}),
		).rejects.toThrow();

		expect((await rowOf(id)).cells[2]).toEqual({
			amountCents: 100,
			source: "override",
		});
	});
});
