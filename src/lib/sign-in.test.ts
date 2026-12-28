import { describe, expect, it } from "vitest";
import { signInRefusal } from "./sign-in.ts";

describe("signInRefusal", () => {
	it("does not tell which of the two was wrong", () => {
		expect(signInRefusal(401)).toBe("E-mail ou senha incorretos.");
		expect(signInRefusal(400)).toBe("E-mail ou senha incorretos.");
	});

	it("says to wait past the limit, and does not blame the password for a server failure", () => {
		expect(signInRefusal(429)).toBe(
			"Muitas tentativas. Aguarde um minuto e tente de novo.",
		);
		expect(signInRefusal(500)).toBe("Não foi possível entrar agora. Tente de novo.");
	});
});
