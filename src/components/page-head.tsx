import type { ReactNode } from "react";
import { openCount } from "@/lib/tickets";

/** A page's title, anything that belongs beside it, and how many tickets are open right now. */
export async function PageHead({ title, children }: { title: string; children?: ReactNode }) {
  const open = await openCount();
  return (
    <header className="page-head">
      <h1 className="rise"><span>{title}</span></h1>
      {children}
      <span className="live"><i aria-hidden="true" />{open} open now</span>
    </header>
  );
}
