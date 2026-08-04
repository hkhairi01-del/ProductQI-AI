import { Loader2Icon } from "lucide-react"

import { cn } from "@/lib/utils"

// Accept only the subset of props we actually use to avoid React @types version
// conflicts that arise when spreading full ComponentProps<"svg"> across packages
// that resolve different @types/react instances.
function Spinner({ className }: { className?: string }) {
  return (
    <Loader2Icon
      role="status"
      aria-label="Loading"
      className={cn("size-4 animate-spin", className)}
    />
  )
}

export { Spinner }
