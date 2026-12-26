"use client";

import { useState } from "react";
import Link from "next/link";
import { MEDIA_SLOT_PATHS } from "@/lib/content/seed";
import type { ArticlePillarCode, LegalArticle } from "@/lib/content/types";

interface ArticlesGridProps {
  articles: LegalArticle[];
  maxItems?: number;
}

const TABS: Array<{ id: "all" | ArticlePillarCode; label: string }> = [
  { id: "all", label: "Tất cả bài viết" },
  { id: "CS", label: "Tình huống thực tế (CS)" },
  { id: "TN", label: "Tin Ngành (TN)" },
  { id: "HT", label: "Hướng Dẫn Thực Hành (HT)" },
];

export function ArticlesGrid({ articles, maxItems }: ArticlesGridProps) {
  const [filter, setFilter] = useState<"all" | ArticlePillarCode>("all");
  const baseList =
    filter === "all" ? articles : articles.filter((a) => a.pillar === filter);
  const visibleArticles =
    typeof maxItems === "number" && maxItems > 0 ? baseList.slice(0, maxItems) : baseList;

  return (
    <>
      <div className="filter-tabs" id="articleFilterTabs" style={{ marginBottom: 18 }}>
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`filter-tab${filter === tab.id ? " active" : ""}`}
            onClick={() => setFilter(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="articles-grid" id="articlesGrid">
        {visibleArticles.map((art) => {
          const thumb =
            art.customCover ||
            MEDIA_SLOT_PATHS[art.photoSlot] ||
            "/assets/images/customs-conference.webp";
          return (
            <article key={art.id} className="article-card">
              <Link href={`/bai-viet/${art.slug}`} className="article-thumb">
                <img src={thumb} alt={art.coverAlt.vi} />
              </Link>
              <div className="article-body">
                <div className="article-meta-row">
                  <span className="article-pillar-chip">{art.pillarLabel.vi}</span>
                  <span>{art.date}</span>
                </div>
                <h3 className="article-title">
                  <Link href={`/bai-viet/${art.slug}`}>{art.title.vi}</Link>
                </h3>
                <p className="article-excerpt">{art.excerpt.vi}</p>
                <div className="article-footer-row">
                  <Link href={`/bai-viet/${art.slug}`} className="article-read-more">
                    Xem thêm &rarr;
                  </Link>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
