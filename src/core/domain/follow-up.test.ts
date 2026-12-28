import { describe, expect, it } from "vitest";
import {
	closedOnAfter,
	daysRemaining,
	dueDateAfter,
	dueLine,
	dueText,
	type FollowUp,
	followUpPanel,
	groupByUrgency,
	openUrgency,
	urgency,
} from "./follow-up.ts";

const today = "2027-03-10";

describe("follow-ups", () => {
	it("is overdue when open and past due", () => {
		expect(urgency({ dueDate: "2027-03-09", status: "scheduled" }, today, 15)).toBe(
			"overdue",
		);
		expect(urgency({ dueDate: "2027-03-09", status: "unscheduled" }, today, 15)).toBe(
			"overdue",
		);
	});

	it("is not overdue on the due date itself", () => {
		expect(urgency({ dueDate: today, status: "scheduled" }, today, 15)).toBe(
			"upcoming",
		);
	});

	it("separates upcoming from later by the alert window", () => {
		expect(urgency({ dueDate: "2027-03-25", status: "scheduled" }, today, 15)).toBe(
			"upcoming",
		);
		expect(urgency({ dueDate: "2027-03-26", status: "scheduled" }, today, 15)).toBe(
			"later",
		);
	});

	it("flags open follow-ups without a date", () => {
		expect(urgency({ dueDate: null, status: "unscheduled" }, today, 15)).toBe(
			"undated",
		);
	});

	it("ignores dates once attended or dropped", () => {
		const past = { dueDate: "2027-01-01", status: "attended" as const };
		expect(urgency(past, today, 15)).toBe("done");
		expect(daysRemaining(past, today)).toBeNull();
	});

	it("counts the panel", () => {
		const panel = followUpPanel(
			[
				{ dueDate: "2027-03-01", status: "scheduled" },
				{ dueDate: "2027-03-01", status: "unscheduled" },
				{ dueDate: null, status: "unscheduled" },
				{ dueDate: "2027-04-01", status: "scheduled" },
				{ dueDate: "2027-01-01", status: "attended" },
				{ dueDate: "2027-01-01", status: "dropped" },
			],
			today,
		);
		expect(panel).toEqual({
			overdue: 2,
			unscheduled: 2,
			scheduled: 2,
			attended: 1,
			dropped: 1,
		});
	});
});

describe("groupByUrgency", () => {
	const today = "2027-03-15";
	const of = (dueDate: string | null, status: FollowUp["status"] = "unscheduled") => ({
		dueDate,
		status,
	});

	it("splits open follow-ups and orders the dated groups by due date", () => {
		const groups = groupByUrgency(
			[
				of("2027-03-14"),
				of("2027-01-10", "scheduled"),
				of("2027-03-30"),
				of("2027-03-15"),
				of("2027-03-31"),
				of(null),
				of("2026-01-01", "attended"),
				of(null, "dropped"),
			],
			today,
			15,
		);
		expect(groups.overdue.map((item) => item.dueDate)).toEqual([
			"2027-01-10",
			"2027-03-14",
		]);
		// Today and the last day of the window are both "upcoming".
		expect(groups.upcoming.map((item) => item.dueDate)).toEqual([
			"2027-03-15",
			"2027-03-30",
		]);
		expect(groups.later.map((item) => item.dueDate)).toEqual(["2027-03-31"]);
		expect(groups.undated).toHaveLength(1);
	});
});

describe("dueDateAfter", () => {
	it("moves the date by whole months, across years", () => {
		expect(dueDateAfter("2027-03-15", 3)).toBe("2027-06-15");
		expect(dueDateAfter("2027-09-15", 4)).toBe("2028-01-15");
		expect(dueDateAfter("2027-12-01", 6)).toBe("2028-06-01");
	});

	it("lands on the last day when the month is shorter", () => {
		expect(dueDateAfter("2027-08-31", 6)).toBe("2028-02-29");
		expect(dueDateAfter("2026-11-30", 3)).toBe("2027-02-28");
		expect(dueDateAfter("2027-05-31", 4)).toBe("2027-09-30");
	});
});

describe("dueText", () => {
	it("says how far the due date is", () => {
		expect(dueText(-64)).toBe("atrasado há 64 dias");
		expect(dueText(-1)).toBe("atrasado há 1 dia");
		expect(dueText(0)).toBe("hoje");
		expect(dueText(1)).toBe("amanhã");
		expect(dueText(15)).toBe("em 15 dias");
	});
});

describe("openUrgency", () => {
	it("reads the urgency of an open follow-up from its due date", () => {
		expect(openUrgency(null, "2027-03-15", 15)).toBe("undated");
		expect(openUrgency("2027-03-14", "2027-03-15", 15)).toBe("overdue");
		expect(openUrgency("2027-03-15", "2027-03-15", 15)).toBe("upcoming");
		expect(openUrgency("2027-03-30", "2027-03-15", 15)).toBe("upcoming");
		expect(openUrgency("2027-03-31", "2027-03-15", 15)).toBe("later");
	});
});

describe("closedOnAfter", () => {
	const open = { status: "scheduled", closedOn: null } as const;
	const old = { status: "attended", closedOn: null } as const;
	const closed = { status: "attended", closedOn: "2027-03-01" } as const;

	it("is today when the follow-up is closed, either way", () => {
		expect(closedOnAfter(open, "attended", today)).toBe(today);
		expect(closedOnAfter(open, "dropped", today)).toBe(today);
	});

	it("is none while open and once reopened", () => {
		expect(closedOnAfter(open, "unscheduled", today)).toBeNull();
		expect(closedOnAfter(closed, "scheduled", today)).toBeNull();
	});

	it("stays as it was while the status does, and is not made up for an old one", () => {
		expect(closedOnAfter(closed, "attended", today)).toBe("2027-03-01");
		expect(closedOnAfter(old, "attended", today)).toBeNull();
	});

	it("is today when it changes how it was closed", () => {
		expect(closedOnAfter(closed, "dropped", today)).toBe(today);
		expect(closedOnAfter(old, "dropped", today)).toBe(today);
	});
});

describe("dueLine", () => {
	const line = (followUp: Partial<Parameters<typeof dueLine>[0]>) =>
		dueLine({
			status: "unscheduled",
			dueDate: "2027-03-20",
			closedOn: null,
			daysRemaining: null,
			...followUp,
		});

	it("says when an open one is due", () => {
		expect(line({ daysRemaining: 5 })).toBe("Previsto para 20/03/2027 · em 5 dias");
		expect(line({ dueDate: null })).toBe("Sem data prevista");
	});

	it("says the day a closed one was closed, in the words of its status", () => {
		const closedOn = "2027-03-15";
		expect(line({ status: "attended", closedOn })).toBe("Compareceu em 15/03/2027");
		expect(line({ status: "dropped", closedOn, dueDate: null })).toBe(
			"Desistiu em 15/03/2027",
		);
	});

	it("does not make up a day for one closed before it was kept", () => {
		expect(line({ status: "attended" })).toBe("Previsto para 20/03/2027");
	});
});
