"use client";
import { useState } from "react";
import { ArrowUpRight, BookOpen } from "lucide-react";
import { asoRules, evidenceNames, type Evidence } from "@/lib/aso-guidance";
export default function AsoKnowledge() {
  const [level, setLevel] = useState<Evidence>("official");
  return (
    <section className="panel reference-library" aria-label="Справочник ASO">
      <div className="panel-head">
        <h2>
          <BookOpen size={17} aria-hidden />
          Справочник ASO
        </h2>
      </div>
      <div className="reference-tabs" aria-label="Вид источника">
        {(Object.keys(evidenceNames) as Evidence[]).map((v) => (
          <button
            key={v}
            aria-pressed={level === v}
            onClick={() => setLevel(v)}
          >
            {evidenceNames[v]}
          </button>
        ))}
      </div>
      <div className="rule-list">
        {asoRules
          .filter((r) => r.level === level)
          .map((r) => (
            <details key={r.id}>
              <summary>{r.title}</summary>
              <p>{r.body}</p>
              <small>
                {r.url ? (
                  <a href={r.url} target="_blank" rel="noreferrer">
                    {r.source} <ArrowUpRight size={12} />
                  </a>
                ) : (
                  r.source
                )}
                {r.prompt ? " · В промпте метаданных" : ""}
              </small>
            </details>
          ))}
      </div>
    </section>
  );
}
