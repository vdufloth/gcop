/**
 * Checks the configuration the web server reads, so a bad value stops the
 * container before the server starts (the server loads its entry on the first
 * request, too late to refuse to start). Usage: node scripts/check-config.ts
 */
import { clientIpHeaderFromEnvironment } from "../src/infra/auth/client-address.ts";

try {
	clientIpHeaderFromEnvironment(process.env);
} catch (error) {
	console.error(error instanceof Error ? error.message : error);
	process.exit(1);
}
