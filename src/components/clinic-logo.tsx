import { type ReactNode, useState } from "react";

/**
 * The address of the clinic's logo image. `version` is part of it so the
 * browser can keep each upload for good and still show a new one at once.
 *
 * Example: `clinicLogoUrl("exemplo", "0193-ab")` →
 * `"/api/clinics/exemplo/logo?v=0193-ab"`.
 */
export function clinicLogoUrl(clinic: string, version: string): string {
	return `/api/clinics/${clinic}/logo?v=${encodeURIComponent(version)}`;
}

/**
 * The clinic's logo, or `fallback` when the clinic has none (`version` null)
 * or the image fails to load. `className` sets the size; the image always
 * keeps its proportion.
 *
 * Example: `<ClinicLogo clinic="exemplo" name="Clínica Exemplo" version={v}
 * className="h-8 max-w-40" fallback={<span>Clínica Exemplo</span>} />`.
 */
export function ClinicLogo({
	clinic,
	name,
	version,
	className = "",
	fallback = null,
}: {
	clinic: string;
	/** The clinic's name: the image's text for who cannot see it. */
	name: string;
	version: string | null;
	className?: string;
	fallback?: ReactNode;
}) {
	const [brokenVersion, setBrokenVersion] = useState<string | null>(null);
	if (version === null || brokenVersion === version) return fallback;
	return (
		<img
			src={clinicLogoUrl(clinic, version)}
			alt={name}
			// Eager and sync: a print (the partner report) must not find it pending.
			loading="eager"
			decoding="sync"
			className={`object-contain ${className}`}
			onError={() => setBrokenVersion(version)}
		/>
	);
}
