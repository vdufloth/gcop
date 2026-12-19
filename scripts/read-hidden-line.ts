import { createInterface } from "node:readline";
import { Writable } from "node:stream";

/**
 * Asks a question on the terminal and reads the answer without showing what is
 * typed. When the input is not a terminal (a pipe), it just reads one line.
 *
 * Example: `const password = await readHiddenLine("Password: ")`.
 */
export function readHiddenLine(question: string): Promise<string> {
	// readline echoes by writing to its output; this one discards everything.
	const silent = new Writable({ write: (_chunk, _encoding, done) => done() });
	const prompt = createInterface({
		input: process.stdin,
		output: silent,
		terminal: process.stdin.isTTY === true,
	});
	process.stderr.write(question);
	return new Promise((resolve) => {
		prompt.question("", (answer) => {
			prompt.close();
			process.stderr.write("\n");
			resolve(answer);
		});
	});
}
