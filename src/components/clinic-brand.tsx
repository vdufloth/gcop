import { ClinicLogo } from "./clinic-logo.tsx";

const NAME = "line-clamp-2 font-heading leading-tight font-semibold";

/**
 * The two arrangements. In the header the logo takes at most 40% of the row
 * (all it needs on a tablet) and the name stays beside it. In the narrow
 * sidebar a wide logo goes above the name, as on the login: the name's box is
 * never narrower than its longest word, so it moves down before a word breaks
 * (one too long for a whole line still does).
 */
const LAYOUT = {
	header: {
		row: "flex min-w-0 items-center gap-3",
		plate: "max-w-[40%] sm:max-w-none",
		logo: "sm:h-8 sm:max-w-48",
		nameBox: "min-w-0",
		name: "text-base wrap-anywhere sm:text-lg",
	},
	narrow: {
		row: "flex flex-wrap items-center gap-x-3 gap-y-1",
		plate: "max-w-full",
		logo: "",
		nameBox: "max-w-full flex-1",
		name: "min-w-28 text-lg wrap-break-word",
	},
};

/**
 * The clinic at the top of the app (the header, or the sidebar on wide
 * screens, `narrow`): its logo and its name, or just the name when there is
 * no logo. With a logo the name is decoration for who sees it (the image
 * already says it to a screen reader). The name wraps to two lines.
 */
export function ClinicBrand({
	clinic,
	narrow = false,
}: {
	clinic: { name: string; logoUrl: string | null };
	narrow?: boolean;
}) {
	const look = narrow ? LAYOUT.narrow : LAYOUT.header;
	const nameClass = `${NAME} ${look.name}`;
	if (clinic.logoUrl === null) {
		return <span className={`min-w-0 ${nameClass}`}>{clinic.name}</span>;
	}
	return (
		<span className={look.row}>
			{/* A light plate behind it: a logo drawn in a dark line stays visible on the tint. */}
			<span
				className={`flex shrink-0 items-center rounded-md bg-card/80 p-1 ${look.plate}`}
			>
				<ClinicLogo
					src={clinic.logoUrl}
					name={clinic.name}
					className={`h-auto max-h-8 max-w-full ${look.logo}`}
					fallback={<span className="sr-only">{clinic.name}</span>}
				/>
			</span>
			<span aria-hidden="true" className={look.nameBox}>
				<span className={nameClass}>{clinic.name}</span>
			</span>
		</span>
	);
}
