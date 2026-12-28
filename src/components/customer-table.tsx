"use client";

import Link from "next/link";
import { useState } from "react";
import { Segmented } from "@/components/charts";
import { Avatar } from "@/components/ticket-ui";

export type Customer = { id: string; name: string; people: number; open: number; urgent: number; recent: number; reply: string; last: string };

const SEGMENTS = [{ id: "all", label: "All" }, { id: "open", label: "Open tickets" }, { id: "clear", label: "All clear" }] as const;

export function CustomerTable({ customers }: { customers: Customer[] }) {
  const [segment, setSegment] = useState<(typeof SEGMENTS)[number]["id"]>("all");
  const [search, setSearch] = useState("");
  const shown = customers.filter(({ name, open }) =>
    (segment === "all" || (segment === "open") === open > 0) && name.toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <>
      <div className="toolbar">
        <Segmented label="Which customers" items={[...SEGMENTS]} value={segment} onChange={setSegment} />
        <input type="search" className="search" placeholder="Search customers" aria-label="Search customers" value={search} onChange={(event) => setSearch(event.target.value)} />
      </div>
      {shown.length === 0 ? <p className="empty">No customers match.</p> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th scope="col">Customer</th><th scope="col">Open</th><th scope="col">Urgent</th><th scope="col">Last 30 days</th><th scope="col">First reply</th><th scope="col">Last activity</th></tr></thead>
            <tbody>
              {shown.map((customer) => (
                <tr key={customer.id}>
                  <td><Link href={`/customers/${customer.id}`}><Avatar name={customer.name} /><span>{customer.name}<small className="hint block">{customer.people} {customer.people === 1 ? "person" : "people"}</small></span></Link></td>
                  <td>{customer.open}</td><td className={customer.urgent ? "priority-urgent" : undefined}>{customer.urgent}</td>
                  <td>{customer.recent}</td><td>{customer.reply}</td><td className="hint">{customer.last}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
