"use client";

import { Search } from "lucide-react";
import { useState } from "react";
import type { Answer } from "@/lib/help";

export function HelpSearch({ answers }: { answers: Answer[] }) {
  const [search, setSearch] = useState("");
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const found = answers.filter(({ topic, question, answer }) => words.every((word) => `${topic} ${question} ${answer}`.toLowerCase().includes(word)));
  const topics = [...new Set(found.map(({ topic }) => topic))];
  return (
    <>
      <section className="ocean help-hero" aria-label="Search">
        <h2>How can we help?</h2>
        <label className="help-search"><Search size={17} aria-hidden="true" /><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search questions" aria-label="Search questions" /></label>
      </section>
      <p className="sr-only" role="status">{words.length ? `${found.length} found` : ""}</p>
      {found.length === 0 && <p className="empty">Nothing matches. Try another word.</p>}
      <div className="help-topics">
        {topics.map((topic) => (
          <section key={topic} className="pane" aria-label={topic}>
            <header className="card-head"><h2>{topic}</h2></header>
            {found.filter((item) => item.topic === topic).map(({ question, answer }) => <details key={question} className="faq"><summary>{question}</summary><p>{answer}</p></details>)}
          </section>
        ))}
      </div>
    </>
  );
}
