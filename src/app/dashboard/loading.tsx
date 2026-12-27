import { TopBar } from "@/components/top-bar";
import { DashboardSkeleton } from "@/components/skeleton";

export default function DashboardLoading() {
  return (
    <div className="flex min-h-screen flex-col">
      <TopBar />
      <DashboardSkeleton />
    </div>
  );
}
