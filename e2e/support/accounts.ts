/*
 * The invented people of the browser suite. The password protects nothing: it
 * only ever exists in the suite's temporary database.
 */

export const SUITE_PASSWORD = "senha-inventada-123";

export interface SuiteUser {
	email: string;
	name: string;
}

/** Member of "exemplo" and of every workshop clinic. */
export const MAIN_USER: SuiteUser = {
	email: "teste@example.com",
	name: "Usuária Teste",
};

/** Member of "outra" only: what she can and cannot reach proves the isolation. */
export const OTHER_USER: SuiteUser = {
	email: "outra@example.com",
	name: "Pessoa Outra",
};
