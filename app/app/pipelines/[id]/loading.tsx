import { BoardSkeleton } from "@/components/kanban/BoardSkeleton";
import { Skeleton } from "@/components/ui/skeleton";

export default function Carregando() {
  return (
    <div className="flex h-full flex-col gap-4">
      <Skeleton className="h-9 w-56" />
      <Skeleton className="h-9 w-full max-w-2xl" />
      <BoardSkeleton />
    </div>
  );
}
