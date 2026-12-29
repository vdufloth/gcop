import { formatCpf, normalizeCpf } from "../core/domain/cpf.ts";
import { isEmailAddress } from "../core/domain/email.ts";
import { formatPhone, normalizePhone } from "../core/domain/phone.ts";
import { formatZipCode, normalizeZipCode } from "../core/domain/zip-code.ts";

/*
 * For `CheckedInput`: a value as it is written, or null when it is wrong.
 *
 * Example: `writtenPhone("11987654321")` → `"(11) 98765-4321"`.
 */

const written =
	(normalize: (text: string) => string | null, format: (digits: string) => string) =>
	(text: string): string | null => {
		const digits = normalize(text);
		return digits === null ? null : format(digits);
	};

export const writtenCpf = written(normalizeCpf, formatCpf);
export const writtenPhone = written(normalizePhone, formatPhone);
export const writtenZipCode = written(normalizeZipCode, formatZipCode);
export const writtenEmail = (text: string) => (isEmailAddress(text) ? text : null);
