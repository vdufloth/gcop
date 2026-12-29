/**
 * The sign of a root canal, at the middle of the crown and over whatever is
 * marked on it: a full dot when treated, an empty ring when only planned. The
 * shape tells them apart without colour, on a grey print too.
 *
 * Example: `<CanalMark center={[105, 85]} radius={9} planned={false} />`, in an `<svg>`.
 */
export function CanalMark({
	center: [x, y],
	radius,
	planned,
}: {
	center: readonly [number, number];
	radius: number;
	planned: boolean;
}) {
	const line = radius * 0.45;
	return (
		<g pointerEvents="none">
			{/* A white edge, for it to stand out on a dark crown. */}
			<circle cx={x} cy={y} r={radius + line} fill="#ffffff" />
			<circle
				cx={x}
				cy={y}
				r={planned ? radius - line / 2 : radius}
				fill={planned ? "#ffffff" : "var(--mark-root-canal)"}
				stroke={planned ? "var(--mark-root-canal)" : undefined}
				strokeWidth={planned ? line : undefined}
			/>
		</g>
	);
}

/** What the two signs mean, below the chart, on the screen and on paper. */
export function CanalLegend() {
	return (
		<ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
			{[false, true].map((planned) => (
				<li key={String(planned)} className="flex items-center gap-1.5">
					<svg aria-hidden="true" viewBox="0 0 16 16" className="size-4 shrink-0">
						<CanalMark center={[8, 8]} radius={5.4} planned={planned} />
					</svg>
					{planned ? "Canal planejado" : "Canal tratado"}
				</li>
			))}
		</ul>
	);
}
