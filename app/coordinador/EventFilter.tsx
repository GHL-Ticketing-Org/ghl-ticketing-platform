// app/coordinador/EventFilter.tsx
"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface EventOption {
  id: string;
  title: string;
}

export default function EventFilter({
  events,
  value,
}: {
  events: EventOption[];
  value: string;
}) {
  const router = useRouter();
  const pathname = usePathname();

  const handleChange = (next: string | null) => {
    const params = new URLSearchParams();
    if (next && next !== "all") params.set("eventId", next);
    router.push(params.toString() ? `${pathname}?${params.toString()}` : pathname);
  };

  return (
    <Select value={value || "all"} onValueChange={handleChange}>
      <SelectTrigger
        aria-label="Filtrar por evento"
        className="h-10 w-full min-w-[240px] rounded-xl border-gray-200 bg-white px-3 text-sm text-slate-700 sm:w-[320px]"
      >
        <SelectValue placeholder="Todos los eventos" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">Todos los eventos</SelectItem>
        {events.map((event) => (
          <SelectItem key={event.id} value={event.id}>
            {event.title}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
