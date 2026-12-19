import { Badge } from "./ui/badge.tsx";

/** Marks a deactivated record in a list; active ones show nothing. */
export function InactiveBadge({ active }: { active: boolean }) {
	return active ? null : <Badge variant="secondary">Inativo</Badge>;
}
