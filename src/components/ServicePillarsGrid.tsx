"use client";

import type { ServicePillar } from "@/lib/content/types";

interface ServicePillarsGridProps {
  pillars: ServicePillar[];
}

export function ServicePillarsGrid({ pillars }: ServicePillarsGridProps) {
  function handlePickService(consultTopic: string) {
    window.dispatchEvent(
      new CustomEvent("thuystalk:select-topic", { detail: { topic: consultTopic } })
    );
    const consultSection = document.getElementById("tu-van");
    if (consultSection) {
      consultSection.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  return (
    <div className="expertise-cards-grid bento-pillars-grid" id="expertiseCardsGrid">
      {pillars.map((card) => (
        <button
          key={card.code}
          type="button"
          className={`expertise-card expertise-card-link ${card.tone}`}
          onClick={() => handlePickService(card.consultTopic)}
          style={{ textAlign: "left", cursor: "pointer" }}
        >
          <span className="exp-num-badge">{card.code}</span>
          <h3>{card.title}</h3>
          <p>{card.desc}</p>
          <span className="exp-tag">{card.tag}</span>
        </button>
      ))}
    </div>
  );
}
