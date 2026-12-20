import { type ReactNode, useState } from "react";

/**
 * The clinic's logo, or `fallback` when the clinic has none (`src` null) or
 * the image fails to load. `src` is the logo's public address
 * (`publicLogoPath`, sent by the server); a new upload has a new address, so
 * the browser keeps each image for good and still shows a new one at once.
 * `className` sets the size; the image always keeps its proportion.
 *
 * Example: `<ClinicLogo src={shell.clinic.logoUrl} name="Clínica Exemplo"
 * className="h-8 max-w-40" fallback={<span>Clínica Exemplo</span>} />`.
 */
export function ClinicLogo({
	src,
	name,
	className = "",
	fallback = null,
}: {
	src: string | null;
	/** The clinic's name: the image's text for who cannot see it. */
	name: string;
	className?: string;
	fallback?: ReactNode;
}) {
	const [brokenSrc, setBrokenSrc] = useState<string | null>(null);
	if (src === null || brokenSrc === src) return fallback;
	return (
		<img
			src={src}
			alt={name}
			// Eager and sync: a print (the partner report) must not find it pending.
			loading="eager"
			decoding="sync"
			className={`object-contain ${className}`}
			onError={() => setBrokenSrc(src)}
		/>
	);
}
