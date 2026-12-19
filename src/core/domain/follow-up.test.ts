import { describe, expect, it } from "vitest";
import { daysRemaining, followUpPanel, urgency } from "./follow-up.ts";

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
