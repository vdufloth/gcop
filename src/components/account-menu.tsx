import { Link } from "@tanstack/react-router";
import { LogOut, UserRound } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { avatarInitials } from "../core/domain/text.ts";
import { Avatar, AvatarFallback } from "./ui/avatar.tsx";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "./ui/dropdown-menu.tsx";
import { useBackCloses } from "./use-back-to-close.ts";
import { focusScreenTitle } from "./use-screen-focus.ts";

/** The user's initials on the theme's colour. */
export function UserAvatar({ name, className }: { name: string; className?: string }) {
	return (
		<Avatar aria-hidden="true" className={className}>
			<AvatarFallback className="bg-primary text-xs font-bold text-primary-foreground">
				{avatarInitials(name)}
			</AvatarFallback>
		</Avatar>
	);
}

/**
 * The text of the menu's trigger: the user's name, or nothing on screen when
 * `hidden` (only the initials show), and what the menu has for screen readers.
 */
export function AccountMenuText({ name, hidden }: { name: string; hidden?: boolean }) {
	return (
		<span className={hidden ? "sr-only" : "min-w-0 flex-1 truncate font-medium"}>
			{name}
			<span className="sr-only">: minha conta e sair</span>
		</span>
	);
}

export interface AccountMenuProps {
	clinic: string;
	userName: string;
	/** Asks "Sair da conta?"; runs once the menu is gone and its trigger has the focus. */
	onSignOut: () => void;
}

/**
 * The signed-in user's menu: "Minha conta" and "Sair", the only one of each
 * layout. `children` is the button that opens it. The browser's "back" closes it
 * and stays on the page.
 *
 * Example: `<AccountMenu {...account} side="top"><button …>…</button></AccountMenu>`.
 */
export function AccountMenu({
	clinic,
	userName,
	onSignOut,
	side,
	children,
}: AccountMenuProps & { side: "top" | "bottom"; children: ReactNode }) {
	const chosen = useRef<"account" | "sign-out" | null>(null);
	const trigger = useRef<HTMLButtonElement>(null);
	const [open, setOpen] = useState(false);
	useBackCloses(open, () => setOpen(false));
	return (
		<DropdownMenu
			open={open}
			onOpenChange={(next) => {
				if (next) chosen.current = null;
				setOpen(next);
			}}
		>
			<DropdownMenuTrigger asChild ref={trigger}>
				{children}
			</DropdownMenuTrigger>
			<DropdownMenuContent
				side={side}
				align="end"
				className="min-w-52"
				onCloseAutoFocus={(event) => {
					if (chosen.current === null) return;
					event.preventDefault();
					if (chosen.current === "account") return focusScreenTitle();
					// The question gives the focus back to whoever had it: the trigger.
					trigger.current?.focus();
					onSignOut();
				}}
			>
				<DropdownMenuLabel className="wrap-anywhere">{userName}</DropdownMenuLabel>
				<DropdownMenuSeparator />
				<DropdownMenuItem
					asChild
					className="min-h-11"
					onSelect={() => {
						chosen.current = "account";
					}}
				>
					<Link to="/$clinic/conta" params={{ clinic }}>
						<UserRound aria-hidden="true" />
						Minha conta
					</Link>
				</DropdownMenuItem>
				<DropdownMenuItem
					className="min-h-11"
					onSelect={() => {
						chosen.current = "sign-out";
					}}
				>
					<LogOut aria-hidden="true" />
					Sair
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
