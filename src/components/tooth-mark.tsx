/**
 * The app's tooth (the drawing of `public/icons/icon.svg`) in the theme's
 * primary, on a tile whose colour `className` gives (white on the login's
 * tinted band, `bg-secondary` on white). Stands in for a clinic
 * without a logo, and for the app itself, on the login. The installed app's
 * icons stay the tooth on the default theme's purple (the manifest is the same for every clinic).
 *
 * Example: `<ToothMark className="size-14 bg-card" />`.
 */
export function ToothMark({ className = "" }: { className?: string }) {
	return (
		<span
			aria-hidden="true"
			data-app-mark="tooth"
			className={`flex shrink-0 items-center justify-center rounded-2xl text-primary ${className}`}
		>
			<svg
				aria-hidden="true"
				viewBox="112 120 288 272"
				className="size-3/5"
				fill="currentColor"
			>
				<path d="M176 128C136 128 116 164 120 204C124 244 144 268 152 308C160 348 162 384 186 384C210 384 214 340 228 308C236 290 246 284 256 284C266 284 276 290 284 308C298 340 302 384 326 384C350 384 352 348 360 308C368 268 388 244 392 204C396 164 376 128 336 128C304 128 288 148 256 148C224 148 208 128 176 128Z" />
			</svg>
		</span>
	);
}
