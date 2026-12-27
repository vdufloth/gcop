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
			{ id: "r1", dueDate: null, status: "attended" },
			{ id: "r2", dueDate: "2027-01-05", status: "dropped" },
			{ id: "r3", dueDate: "2027-04-01", status: "scheduled" },
			{ id: "r4", dueDate: "2027-06-01", status: "dropped" },
		],
		today: "2027-03-15",
	});

	it("goes from the newest to the oldest, without what is to come", () => {
		expect(history.map((item) => [item.date, item.of])).toEqual([
			["2027-06-01", "followUp"],
			["2027-03-14", "appointment"],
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
