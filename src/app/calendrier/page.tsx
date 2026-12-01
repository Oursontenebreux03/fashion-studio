"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { CalendarView } from "@/features/calendar/CalendarView";

// ?jour=AAAA-MM-JJ : ouvre le calendrier sur ce jour.
function Calendar() {
  const jour = useSearchParams().get("jour");
  return <CalendarView key={jour ?? ""} initialDay={jour && /^\d{4}-\d{2}-\d{2}$/.test(jour) ? jour : undefined} />;
}

export default function CalendrierPage() {
  return (
    <Suspense>
      <Calendar />
    </Suspense>
  );
}
