import { Link } from "@tanstack/react-router";
import {
	Table,
	TableBody,
	TableCaption,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "../../../components/ui/table.tsx";

const ROLE_LABEL = { owner: "Responsável", admin: "Administrador" } as const;

export function MembersList({
	clinic,
	members,
}: {
	clinic: string;
	members: { name: string; email: string; role: keyof typeof ROLE_LABEL }[];
}) {
	return (
		<div className="flex flex-col gap-3">
			<h2 className="font-medium">Usuários com acesso</h2>
			<Table>
				<TableCaption className="sr-only">Usuários com acesso</TableCaption>
				<TableHeader>
					<TableRow>
						<TableHead scope="col">Nome</TableHead>
						<TableHead scope="col">E-mail</TableHead>
						<TableHead scope="col">Papel</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
					{members.map((member) => (
						<TableRow key={member.email}>
							{/* Wrapped, never wider than the screen: a table that scrolls
							    sideways with nothing to focus cannot be scrolled by keyboard. */}
							<TableCell className="whitespace-normal wrap-anywhere">
								{member.name}
							</TableCell>
							<TableCell className="whitespace-normal wrap-anywhere">
								{member.email}
							</TableCell>
							<TableCell>{ROLE_LABEL[member.role]}</TableCell>
						</TableRow>
					))}
				</TableBody>
			</Table>
			<p className="text-sm text-muted-foreground">
				Usuários são criados por quem administra o servidor (comando{" "}
				<code>user:create</code>). Cada pessoa troca a própria senha em{" "}
				<Link to="/$clinic/conta" params={{ clinic }} className="underline">
					Minha conta
				</Link>
				.
			</p>
		</div>
	);
}
