import { describe, expect, it } from "vitest";
import {
	chargeTotals,
	chargeWhen,
	dayWord,
	haveHomonym,
	mergeUpcoming,
	nothingUpcoming,
	orderCharges,
	type UpcomingVisit,
	upcomingTip,
	upcomingWindow,
} from "./home.ts";

const TODAY = "2027-03-15";

function followUp(
	id: string,
	date: string,
	overrides: Partial<Extract<UpcomingVisit, { of: "followUp" }>> = {},
): UpcomingVisit {
	return {
		of: "followUp",
		id,
		date,
		patientId: "p1",
		patientName: "Paciente Teste",
		patientActive: true,
		status: "unscheduled",
		patientHint: null,
		whatsAppUrl: null,
		...overrides,
	};
}

function appointment(id: string, date: string, patientId = "p1"): UpcomingVisit {
	return {
		of: "appointment",
		id,
		date,
		patientId,
		patientName: "Paciente Teste",
		patientActive: true,
		patientHint: null,
		whatsAppUrl: null,
		procedureName: "Limpeza",
		partnerName: null,
	};
}

const ids = (visits: { id: string }[]) => visits.map((visit) => visit.id);

describe("upcomingWindow", () => {
	it("goes to the last day of the alert, follow-ups from today and appointments from tomorrow", () => {
		expect(upcomingWindow(TODAY, 15)).toEqual({
			followUps: { from: "2027-03-15", to: "2027-03-30" },
			appointments: { from: "2027-03-16", to: "2027-03-30" },
		});
	});

	it("has no day for appointments with an alert of 0 days", () => {
		const { followUps, appointments } = upcomingWindow(TODAY, 0);
		expect(followUps).toEqual({ from: TODAY, to: TODAY });
		expect(appointments.from > appointments.to).toBe(true);
	});
});

describe("mergeUpcoming", () => {
	it("orders by date and then by name, ignoring accents", () => {
		const merged = mergeUpcoming([
			followUp("bruno", "2027-03-20", { patientId: "b", patientName: "Bruno Teste" }),
			appointment("late", "2027-03-22"),
			followUp("agata", "2027-03-20", { patientId: "a", patientName: "Ágata Teste" }),
		]);
		expect(ids(merged)).toEqual(["agata", "bruno", "late"]);
	});

	it("counts the same patient on the same day once, keeping the most certain record", () => {
		const day = "2027-03-20";
		const planned = followUp("planned", day);
		const scheduled = followUp("scheduled", day, { status: "scheduled" });
		expect(ids(mergeUpcoming([planned, scheduled]))).toEqual(["scheduled"]);
		expect(ids(mergeUpcoming([planned, scheduled, appointment("a", day)]))).toEqual([
			"a",
		]);
		expect(ids(mergeUpcoming([appointment("a", day), appointment("b", day)]))).toEqual([
			"a",
		]);
	});

	it("gives the appointment the contact of the follow-up, whichever comes first", () => {
		const day = "2027-03-20";
		const contact = {
			patientHint: "Resp. Responsável Teste",
			whatsAppUrl: "https://wa.me/5511987654321",
		};
		const planned = followUp("planned", day, contact);
		const merged = { ...appointment("a", day), ...contact };
		expect(mergeUpcoming([planned, appointment("a", day)])).toEqual([merged]);
		expect(mergeUpcoming([appointment("a", day), planned])).toEqual([merged]);
	});

	it("keeps another day and another patient of the same name", () => {
		const merged = mergeUpcoming([
			followUp("one", "2027-03-20"),
			appointment("other-day", "2027-03-21"),
			appointment("homonym", "2027-03-20", "p2"),
		]);
		expect(ids(merged).sort()).toEqual(["homonym", "one", "other-day"]);
	});
});

describe("charges", () => {
	it("come overdue first, then by date", () => {
		const charge = (id: string, date: string, overdue = false) => ({
			id,
			date,
			overdue,
		});
		const ordered = orderCharges([
			charge("november", "2026-11-10"),
			charge("april", "2027-04-05"),
			charge("late", "2027-03-03", true),
			charge("later", "2027-02-01", true),
			charge("march", "2027-03-15"),
		]);
		expect(ids(ordered)).toEqual(["later", "late", "november", "march", "april"]);
	});

	it("add the balances and the other revenue", () => {
		expect(
			chargeTotals({ count: 2, openCents: 10_050 }, [
				{ amountCents: 5000, overdue: true },
				{ amountCents: 1, overdue: false },
			]),
		).toEqual({ count: 4, totalCents: 15_051, overdueCount: 1 });
		expect(chargeTotals({ count: 0, openCents: 0 }, [])).toEqual({
			count: 0,
			totalCents: 0,
			overdueCount: 0,
		});
	});

	it("say how late they are, since when or for when", () => {
		const when = (date: string, overdue = false) =>
			chargeWhen({ date, overdue }, TODAY);
		expect(when("2027-03-03", true)).toBe("Atrasada há 12 dias");
		expect(when("2027-03-14", true)).toBe("Atrasada há 1 dia");
		expect(when("2026-11-10")).toBe("Desde 10/11/2026");
		expect(when(TODAY)).toBe("Para hoje");
		expect(when("2027-04-05")).toBe("Para 05/04/2027");
	});
});

describe("the words of the upcoming list", () => {
	it("say the clinic's number of days, in the right number", () => {
		expect(upcomingTip(15)).toBe("Mostrando próximos 15 dias");
		expect(upcomingTip(1)).toBe("Mostrando hoje e amanhã");
		expect(upcomingTip(0)).toBe("Mostrando só hoje");
		expect(nothingUpcoming(15)).toBe("Nada previsto para os próximos 15 dias.");
		expect(nothingUpcoming(1)).toBe("Nada previsto para hoje e amanhã.");
		expect(nothingUpcoming(0)).toBe("Nada previsto para hoje.");
	});

	it("name the day", () => {
		expect(dayWord(TODAY, TODAY)).toBe("Hoje");
		expect(dayWord("2027-03-16", TODAY)).toBe("Amanhã");
		expect(dayWord("2027-03-20", TODAY)).toBe("Sábado");
		expect(dayWord("2027-03-30", TODAY)).toBe("Terça-feira");
	});
});

describe("haveHomonym", () => {
	const row = (id: string, name: string) => ({ id, name });

	it("marks the rows of different people of one name, without case or accents", () => {
		const rows = [row("1", "Ágata Teste"), row("2", "Bia"), row("3", "agata  teste")];
		expect(haveHomonym(rows)).toEqual([true, false, true]);
		expect(haveHomonym([])).toEqual([]);
	});

	it("leaves out the same person twice, unless somebody else has the name", () => {
		const twice = [row("1", "Ágata"), row("1", "Ágata")];
		expect(haveHomonym(twice)).toEqual([false, false]);
		expect(haveHomonym([...twice, row("2", "agata")])).toEqual([true, true, true]);
	});
});
