import { beforeEach, describe, expect, it } from "vitest";
import { categoryNamed } from "../../test-support/expense-fixtures.ts";
import { createTestApp, type TestApp } from "../../test-support/test-app.ts";
import { DEFAULT_CHART } from "../domain/chart-of-accounts.ts";
import { CLINIC_DEFAULTS } from "../domain/clinic.ts";
import type { ClinicContext } from "./context.ts";
import {
	createExpenseCategory,
	createExpenseGroup,
	listChartOfAccounts,
	seedDefaultChart,
	setExpenseGroupActive,
	updateExpenseCategory,
	updateExpenseGroup,
} from "./expense-categories.ts";

let app: TestApp;
let context: ClinicContext;

beforeEach(async () => {
	app = createTestApp();
	context = await app.seedClinic("exemplo", "user-1");
});

describe("the chart of accounts", () => {
	it("starts with the default chart, in its order, once", async () => {
		expect(await seedDefaultChart(app.repos, context.clinic.id)).toBe(false);
		const { groups } = await listChartOfAccounts(app.repos, context);
		expect(groups.map((group) => group.name)).toEqual(
			DEFAULT_CHART.map((group) => group.name),
		);
		expect(groups.find((group) => group.name === "Impostos")?.kind).toBe("cash_only");
	});

	it("adds a group last and a category in it; names are unique, case and accents ignored", async () => {
		const { id } = await createExpenseGroup(app.repos, context, {
			name: "Educação",
			kind: "result",
		});
		await createExpenseCategory(app.repos, context, { name: "Cursos", groupId: id });
		const { groups } = await listChartOfAccounts(app.repos, context);
		expect(groups.at(-1)).toMatchObject({
			name: "Educação",
			categories: [expect.objectContaining({ name: "Cursos" })],
		});
		await expect(
			createExpenseGroup(app.repos, context, { name: "EDUCACAO", kind: "result" }),
		).rejects.toThrow("Já existe um grupo com esse nome.");
		await expect(
			createExpenseCategory(app.repos, context, { name: "pró labore", groupId: id }),
		).rejects.toThrow("Já existe uma categoria com esse nome.");
	});

	it("moves a category to another active group and renames a group's kind", async () => {
		const tax = (await listChartOfAccounts(app.repos, context)).groups.find(
			(group) => group.name === "Impostos",
		);
		if (!tax) throw new Error("no group");
		const category = await categoryNamed(app, context, "Contabilidade");
		await updateExpenseCategory(app.repos, context, {
			id: category,
			name: "Contador",
			groupId: tax.id,
		});
		await updateExpenseGroup(app.repos, context, {
			id: tax.id,
			name: "Tributos",
			kind: "result",
		});
		const moved = (await listChartOfAccounts(app.repos, context)).groups.find(
			(group) => group.id === tax.id,
		);
		expect(moved).toMatchObject({ name: "Tributos", kind: "result" });
		expect(moved?.categories.map((each) => each.name)).toContain("Contador");

		await setExpenseGroupActive(app.repos, context, { id: tax.id, active: false });
		await expect(
			createExpenseCategory(app.repos, context, { name: "Nova", groupId: tax.id }),
		).rejects.toThrow("Este grupo está inativo.");
	});
});

it("gives the default chart to a clinic older than it, once", async () => {
	await app.repos.clinics.insert({
		...CLINIC_DEFAULTS,
		id: "old",
		slug: "antiga",
		name: "Clínica Antiga",
	});
	expect(await seedDefaultChart(app.repos, "old")).toBe(true);
	expect(await seedDefaultChart(app.repos, "old")).toBe(false);
	const groups = await app.repos.chartOfAccounts.listGroups("old");
	expect(groups).toHaveLength(DEFAULT_CHART.length);
});
