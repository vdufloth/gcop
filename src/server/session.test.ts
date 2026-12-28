import { isNotFound, isRedirect } from "@tanstack/react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createTestApp, type TestApp } from "../test-support/test-app.ts";
import { requireClinicContext } from "./session.ts";

/** What the request being served brings: its session's account and its headers. */
const request = vi.hoisted(() => ({
	userId: null as string | null,
	headers: new Headers(),
	db: null as unknown,
}));

vi.mock("@tanstack/react-start/server", () => ({ getRequest: () => request }));
vi.mock("../infra/auth/auth-server.ts", () => ({
	getAuth: () => ({
		api: {
			getSession: async () =>
				request.userId === null ? null : { user: { id: request.userId } },
		},
	}),
	getSessionAccount: vi.fn(),
}));
vi.mock("../infra/db/client.ts", async (original) => ({
	...(await original<typeof import("../infra/db/client.ts")>()),
	getDb: () => request.db,
}));

describe("requireClinicContext", () => {
	let app: TestApp;
	beforeEach(async () => {
		app = createTestApp();
		request.db = app.db;
		await app.seedClinic("exemplo", "conta-a");
		await app.seedClinic("outra", "conta-b");
	});

	const arrive = (userId: string | null, pageAccount?: string) => {
		request.userId = userId;
		request.headers = new Headers(
			pageAccount === undefined ? {} : { "x-gcop-page-account": pageAccount },
		);
	};
	const refusal = (slug: string) => requireClinicContext(slug).catch((error) => error);

	it("accepts the session's account, said by its page or not", async () => {
		arrive("conta-a");
		expect((await requireClinicContext("exemplo")).userId).toBe("conta-a");
		arrive("conta-a", "conta-a");
		expect((await requireClinicContext("exemplo")).userId).toBe("conta-a");
	});

	it("takes a page of another account for one whose session ended", async () => {
		const clinic = await app.repos.clinics.findBySlug("exemplo");
		await app.seedClinic("terceira", "conta-c");
		// Even with access to the same clinic: it would sign what the other typed.
		await app.repos.clinics.addMember(clinic?.id ?? "", "conta-c", "owner");
		arrive("conta-c");
		expect((await requireClinicContext("exemplo")).userId).toBe("conta-c");
		arrive("conta-c", "conta-a");
		expect(isRedirect(await refusal("exemplo"))).toBe(true);
	});

	it("never gives access for what the page says", async () => {
		arrive(null, "conta-a");
		expect(isRedirect(await refusal("exemplo"))).toBe(true);
		arrive("conta-b", "conta-a");
		expect(isRedirect(await refusal("exemplo"))).toBe(true);
		arrive("conta-b", "conta-b");
		expect(isNotFound(await refusal("exemplo"))).toBe(true);
	});
});
