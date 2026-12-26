"use client";

import { useState } from "react";
import Link from "next/link";
import { MEDIA_SLOT_PATHS, VIDEO_CATEGORIES } from "@/lib/content/seed";
import type { VideoCategoryCode, VideoEpisode } from "@/lib/content/types";

interface VideoShowcaseProps {
  videos: VideoEpisode[];
}

export function VideoShowcase({ videos }: VideoShowcaseProps) {
  const [filter, setFilter] = useState<"all" | VideoCategoryCode>("all");
  const filtered =
    filter === "all" ? videos : videos.filter((v) => v.cm === filter);
  const [selectedId, setSelectedId] = useState<string>(videos[0]?.id || "");
  const [playYoutube, setPlayYoutube] = useState(false);

  const activeVid =
    filtered.find((v) => v.id === selectedId) || filtered[0] || videos[0];

  const activeThumb =
    activeVid?.customCover ||
    MEDIA_SLOT_PATHS[activeVid?.thumbSlot || "aboutSpeaker"] ||
    "/assets/images/about-speaker.webp";

  return (
    <>
      <div className="filter-tabs" id="videoFilterTabs" style={{ marginBottom: 20 }}>
        {VIDEO_CATEGORIES.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`filter-tab${filter === tab.id ? " active" : ""}`}
            onClick={() => {
              setFilter(tab.id);
              setPlayYoutube(false);
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeVid && (
        <div className="video-showcase-grid">
          <div className="featured-video-card">
            <div className="video-player-stage">
              {activeVid.youtubeEmbedId ? (
                playYoutube ? (
                  <div className="tt-video-frame">
                    <iframe
                      src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(
                        activeVid.youtubeEmbedId
                      )}?autoplay=1&rel=0`}
                      title={activeVid.title.vi}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                ) : (
                  <>
                    <img
                      src={activeThumb}
                      alt={activeVid.coverAlt.vi}
                      className="video-poster-img"
                    />
                    <div className="video-play-overlay video-poster-overlay">
                      <button
                        type="button"
                        className="video-play-trigger-btn"
                        onClick={() => setPlayYoutube(true)}
                      >
                        <span className="video-play-circle" aria-hidden="true">
                          &#9654;
                        </span>
                        <span className="video-play-label">
                          Bấm để phát Video ({activeVid.duration || "YouTube"})
                        </span>
                      </button>
                    </div>
                  </>
                )
              ) : (
                <>
                  <img
                    src={activeThumb}
                    alt={activeVid.coverAlt.vi}
                    className="video-poster-img"
                  />
                  <div className="video-coming-soon-bar">
                    <span className="video-coming-soon-label">
                      {activeVid.cmLabel.vi} | Sắp phát hành trên YouTube @thuystalk (Đã có bài tóm tắt)
                    </span>
                    <Link
                      href={`/video/${activeVid.slug}`}
                      className="btn btn-primary btn-sm"
                    >
                      Đọc nội dung chi tiết
                    </Link>
                  </div>
                </>
              )}
            </div>

            <div className="featured-video-info">
              <span className="video-series-kicker">
                @THUYSTALK OFFICIAL SERIES | {activeVid.date}
              </span>
              <h3>
                <Link href={`/video/${activeVid.slug}`} className="video-stage-title-link">
                  {activeVid.title.vi}
                </Link>
              </h3>
              <p>{activeVid.desc.vi}</p>
              <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                <Link
                  href={`/video/${activeVid.slug}`}
                  className="btn btn-primary btn-sm"
                  id="readFullScriptBtn"
                >
                  Đọc nội dung chi tiết
                </Link>
                <a
                  href={activeVid.youtubeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-hero-outline btn-sm"
                >
                  Xem kênh YouTube @thuystalk
                </a>
              </div>
            </div>
          </div>

          <div className="video-playlist-col">
            {filtered.map((vid) => {
              const thumb =
                vid.customCover ||
                MEDIA_SLOT_PATHS[vid.thumbSlot] ||
                "/assets/images/about-speaker.webp";
              const isSelected = activeVid.id === vid.id;
              return (
                <button
                  key={vid.id}
                  type="button"
                  className={`video-list-item${isSelected ? " active" : ""}`}
                  onClick={() => {
                    setSelectedId(vid.id);
                    setPlayYoutube(false);
                  }}
                  style={{ width: "100%", textAlign: "left" }}
                >
                  <div className="video-list-thumb">
                    <img src={thumb} alt={vid.coverAlt.vi} />
                    <span className="dur">
                      {vid.youtubeEmbedId ? vid.duration : "Sắp ra mắt"}
                    </span>
                  </div>
                  <div className="video-list-meta">
                    <span className="cm-tag">{vid.cmLabel.vi}</span>
                    <h4>{vid.title.vi}</h4>
                    <span className="date">{vid.date} | YouTube @thuystalk</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}
