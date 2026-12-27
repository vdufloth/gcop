import type { Locator, Page } from "@playwright/test";
import {
	currentTerms,
	forecastOf,
	openAppointments,
	receiptCommission,
	type Settlement,
	settlementOf,
} from "../model/calculator.ts";
import {
	APPOINTMENTS,
	CLINIC,
	type ModelAppointment,
	PATIENTS,
} from "../model/dataset.ts";
import { brDate, brl, percent } from "../model/money.ts";
import {
	expectForecast,
	expectStatus,
	listRows,
} from "../support/appointment-screens.ts";
import { expect, test } from "../support/fixtures.ts";
import { figureOf, loosely, openScreen } from "../support/screen.ts";

/*
 * The seeded appointments of "exemplo" as the lists and the appointment pages show them,
 * against the independent calculator. Nothing here writes.
 */

const SLUG = CLINIC.slug;

function appointmentOf(key: string): ModelAppointment {
	const appointment = APPOINTMENTS.find((each) => each.key === key);
	if (!appointment)
		throw new Error(`Unknown appointment "${key}"; expected a key of APPOINTMENTS.`);
	return appointment;
}

function whoOf(appointment: ModelAppointment): string {
	const patient = PATIENTS.find((each) => each.key === appointment.patient);
	if (!patient)
		throw new Error(`Appointment "${appointment.key}" has no patient in PATIENTS.`);
	return patient.name;
}

/** "Recebido … · falta …", as a row says it. */
function settlementText(settled: Settlement): string {
	if (settled.received <= 0) return "Nada recebido";
	const received = `Recebido ${brl(settled.received)}`;
	if (settled.overpaid > 0) return `${received} · pago a mais ${brl(settled.overpaid)}`;
	return settled.open > 0 ? `${received} · falta ${brl(settled.open)}` : received;
}

async function expectRow(row: Locator, appointment: ModelAppointment): Promise<void> {
	const settled = settlementOf(appointment.key);
	await expect(row).toContainText(whoOf(appointment));
	await expect(row).toContainText(brDate(appointment.date));
	await expect(row).toContainText(brl(appointment.amount));
	await expect(row).toContainText(settlementText(settled));
	await expect(row.getByText(settled.status, { exact: true })).toBeVisible();
}

/**
 * A row of the month table (from `lg` on): one figure per column, after date,
 * who, what and partner.
 */
async function expectTableRow(
	row: Locator,
	appointment: ModelAppointment,
): Promise<void> {
	const settled = settlementOf(appointment.key);
	const cells = row.getByRole("cell");
	await expect(cells.nth(1)).toHaveText(whoOf(appointment));
	await expect(cells.nth(4)).toHaveText(brl(appointment.amount));
	await expect(cells.nth(5)).toHaveText(brl(settled.received));
	const missing =
		settled.overpaid > 0
			? new RegExp(`^pago a mais\\s*${loosely(brl(settled.overpaid))}$`)
			: settled.open > 0
				? brl(settled.open)
				: "—";
	await expect(cells.nth(6)).toHaveText(missing);
	await expect(cells.nth(7)).toHaveText(
		currentTerms(appointment).invoice ? "Sim" : "Não",
	);
	await expect(row.getByText(settled.status, { exact: true })).toBeVisible();
}

const open = openAppointments();
const openTotal = open.reduce((total, appointment) => total + appointment.open, 0);

test("the open-appointments view lists every appointment with a balance, oldest first @phone", async ({
	page,
}) => {
	// The old partial one, the one without receipts
	// in March and the one dated next month.
	expect(open.map((appointment) => appointment.key)).toEqual([
		"oldOpen",
		"noPartner",
		"nextMonth",
	]);
	await openScreen(page, `/${SLUG}/atendimentos/em-aberto`, "Em aberto");
	await expect(figureOf(page, "A receber")).toHaveText(brl(openTotal));
	await expect(page.getByText(`${open.length} atendimentos com saldo.`)).toBeVisible();
	const rows = listRows(page);
	await expect(rows).toHaveCount(open.length);
	for (const [index, { key }] of open.entries()) {
		await expectRow(rows.nth(index), appointmentOf(key));
	}
	// Nothing paid or overpaid in this view.
	await expect(page.getByRole("main")).not.toContainText("pago a mais");
});

test("the home lists the same open appointments and links to the view with the same total @phone", async ({
	page,
}) => {
	await openScreen(page, `/${SLUG}`, /^Resumo de/);
	// The list right under its heading: the home has follow-up lists too.
	const rows = page
		.getByRole("heading", { name: "Atendimentos em aberto" })
		.locator("xpath=following-sibling::ul[1]")
		.getByRole("listitem");
	await expect(rows).toHaveCount(open.length);
	for (const [index, { key }] of open.entries()) {
		await expectRow(rows.nth(index), appointmentOf(key));
	}
	const link = page.getByRole("link", {
		name: `Ver ${open.length === 1 ? "o" : "os"} ${open.length} ${open.length === 1 ? "atendimento" : "atendimentos"} em aberto de todos os meses`,
	});
	await expect(link).toBeVisible();
	await expect(page.getByText(`(${brl(openTotal)} a receber)`)).toBeVisible();
	await link.click();
	await expect(figureOf(page, "A receber")).toHaveText(brl(openTotal));
});

const MONTHS = [
	...new Set(APPOINTMENTS.map((appointment) => appointment.date.slice(0, 7))),
];

for (const month of MONTHS) {
	const ofMonth = APPOINTMENTS.filter((appointment) =>
		appointment.date.startsWith(month),
	);

	test(`the list of ${month} shows each appointment's status and the month's totals`, async ({
		page,
	}) => {
		await openScreen(page, `/${SLUG}/atendimentos?month=${month}`, "Atendimentos");
		const rows = listRows(page);
		await expect(rows).toHaveCount(ofMonth.length);
		for (const appointment of ofMonth) {
			// No two seeded appointments of a month share a day.
			await expectTableRow(
				rows.filter({ hasText: brDate(appointment.date) }),
				appointment,
			);
		}
		const settled = ofMonth.map((appointment) => settlementOf(appointment.key));
		const sum = (pick: (each: Settlement) => number) =>
			settled.reduce((total, each) => total + pick(each), 0);
		const billed = ofMonth.reduce(
			(total, appointment) => total + appointment.amount,
			0,
		);
		await expect(figureOf(page, "Valor")).toHaveText(brl(billed));
		await expect(figureOf(page, "Recebido destes atendimentos")).toHaveText(
			brl(sum((each) => each.received)),
		);
		await expect(figureOf(page, "Em aberto")).toHaveText(brl(sum((each) => each.open)));
	});
}

/** From the month list to the page of a seeded appointment. */
async function openAppointmentPage(
	page: Page,
	appointment: ModelAppointment,
): Promise<void> {
	const month = appointment.date.slice(0, 7);
	await openScreen(page, `/${SLUG}/atendimentos?month=${month}`, "Atendimentos");
	await listRows(page)
		.filter({ hasText: brDate(appointment.date) })
		.getByRole("link")
		.click();
	await expect(page.getByRole("heading", { name: "Previsto" })).toBeVisible();
}

async function expectSettlement(
	page: Page,
	appointment: ModelAppointment,
): Promise<void> {
	const settled = settlementOf(appointment.key);
	await expectStatus(page, settled.status);
	await expect(figureOf(page, "Valor")).toHaveText(brl(appointment.amount));
	await expect(figureOf(page, "Recebido")).toHaveText(brl(settled.received));
	await expect(figureOf(page, "Em aberto")).toHaveText(brl(settled.open));
	const overpaid = page.getByText(`pago a mais ${brl(settled.overpaid)}`);
	await expect(overpaid).toHaveCount(settled.overpaid > 0 ? 1 : 0);
}

async function expectReceipts(
	page: Page,
	appointment: ModelAppointment,
): Promise<void> {
	for (const receipt of appointment.receipts) {
		const commission = receiptCommission(receipt);
		// A follow-up of the appointment may carry the same date: the receipt is the row with figures.
		const row = listRows(page)
			.filter({ hasText: `${brDate(receipt.date)} ·` })
			.filter({ hasText: "Comissão R$" });
		await expect(row).toContainText(receipt.method ?? "Forma não informada");
		await expect(row).toContainText(brl(receipt.amount));
		await expect(row).toContainText(`Comissão ${brl(commission)}`);
	}
}

const DETAILED = [
	"twoMonths",
	"overpaid",
	"movedPartner",
	"zeroCommission",
	"noPartner",
];

for (const key of DETAILED) {
	test(`the page of the appointment "${key}" shows its forecast, its situation and its receipts`, async ({
		page,
	}) => {
		const appointment = appointmentOf(key);
		const terms = currentTerms(appointment);
		const forecast = forecastOf(key);
		await openAppointmentPage(page, appointment);
		await expect(
			page.getByRole("heading", { name: whoOf(appointment), level: 1 }),
		).toBeVisible();
		await expectSettlement(page, appointment);
		await expectForecast(page, {
			taxLabel: terms.invoice ? "Imposto (6%)" : "Imposto (sem nota)",
			tax: brl(forecast.tax),
			commissionLabel: `Comissão (${percent(terms.commissionBps)})`,
			commission: brl(forecast.commission),
			transfer: brl(forecast.transfer),
			profit: brl(forecast.profit),
		});
		await expect(figureOf(page, "Material a repassar")).toHaveText(
			brl(appointment.material),
		);
		await expectReceipts(page, appointment);
	});
}
