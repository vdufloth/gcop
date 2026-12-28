import { describe, expect, it } from "vitest";
import { patientHistory } from "./patient-history.ts";

describe("patientHistory", () => {
	const history = patientHistory({
		notes: [
			{ id: "n1", date: "2027-03-10", appointment: { id: "e1" } },
			{ id: "n2", date: "2027-03-10", appointment: null },
		],
		forms: [
			{ id: "f1", date: "2027-03-12", status: "draft" },
			{ id: "f2", date: "2027-03-10", status: "completed" },
		],
		teeth: [{ date: "2027-03-10" }],
		appointments: [
			{ id: "e1", date: "2027-03-10" },
			{ id: "e2", date: "2027-03-14" },
			{ id: "e3", date: "2027-03-16" },
		],
		followUps: [
			{ dueDate: null, closedOn: null, status: "attended" },
			{ dueDate: "2027-01-05", closedOn: null, status: "dropped" },
			{ dueDate: "2027-04-01", closedOn: null, status: "scheduled" },
			{ dueDate: "2027-06-01", closedOn: null, status: "dropped" },
			// On the day it was closed, whatever it was planned for.
			{ dueDate: "2027-07-01", closedOn: "2027-03-13", status: "attended" },
		],
		today: "2027-03-15",
	});

	it("goes from the newest to the oldest, without what is to come", () => {
		expect(history.map((item) => [item.date, item.of])).toEqual([
			["2027-06-01", "followUp"],
			["2027-03-14", "appointment"],
			["2027-03-13", "followUp"],
			["2027-03-10", "note"],
			["2027-03-10", "note"],
			["2027-03-10", "form"],
			["2027-03-10", "teeth"],
			["2027-01-05", "followUp"],
			[null, "followUp"],
		]);
	});

	it("shows an appointment with a note once, found under both filters", () => {
		const noted = history.filter((item) => item.of === "note");
		expect(noted.map((item) => item.kinds)).toEqual([
			["note"],
			["note", "appointment"],
		]);
	});
});
