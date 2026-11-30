"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { tr } from "@/lib/i18n";

const ridge = {
  src: "/art/atlas-ridge.webp",
  width: 1122,
  height: 1402,
  sizes: "(max-width: 740px) 100vw, 55vw",
} as const;

function RouteIcon() {
  return (
    <svg className="showcase-icon" viewBox="0 0 128 128" aria-hidden>
      <rect width="128" height="128" fill="#e96537" />
      <g fill="none" stroke="#833219" strokeWidth=".7" opacity=".33">
        <path d="M-8 67C17 64 19 42 33 25S64 14 66-6M-8 77C20 73 25 49 39 31S70 19 75-5M-8 88C25 82 30 57 45 38S80 25 84-5M-5 99C31 91 37 65 53 45S89 31 94-6" />
        <path d="M39 137C52 113 74 120 91 102S107 69 137 64M50 137C63 122 80 126 98 107S117 77 137 73M64 137C77 132 89 131 105 113S126 86 137 82" />
      </g>
      <g transform="rotate(16 64 64)">
        <path d="M64 23 96 96 64 81 32 96Z" fill="#fff5df" />
        <path d="M64 23 96 96 64 81Z" fill="#312921" />
      </g>
    </svg>
  );
}

// Contour lines and waypoints remain legible as the portrait preview scales.
function RouteMap() {
  return (
    <svg
      className="showcase-map"
      viewBox="0 0 300 220"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden
    >
      <rect width="300" height="220" fill="#eee9dc" />
      <g fill="none" stroke="#cbc4b1" strokeWidth="1.4">
        <path d="M-17 77C12 13 52 74 91 34S150-3 165-22M-16 93C22 22 56 86 102 45S155 12 183-22M-15 109C31 36 66 95 112 58S169 21 199-20M-13 126C34 51 71 111 125 70S182 32 214-22M-12 143C44 62 80 127 136 83S197 41 229-22M-10 161C48 78 87 137 149 97S210 55 246-19" />
        <path d="M38 235C76 184 118 222 155 176S186 117 231 117 272 79 314 85M54 236C87 198 129 231 168 188S200 131 241 130 284 91 315 98M77 236C111 210 142 239 181 201S213 144 251 144 293 107 315 111M111 238C145 222 155 246 195 216S225 159 264 156 302 119 315 126M156 239C182 232 195 235 209 223S243 170 277 170 308 148 317 146" />
      </g>
      <path
        d="M3 225C34 188 51 189 61 164S97 142 93 123 111 100 129 89 132 62 161 52 179 26 192-9"
        fill="none"
        stroke="#a0bbc0"
        strokeWidth="3"
      />
      <path
        d="m57 158 30-18 5-15 28-3 12-20 25 3 9-15 21 4 23-23 25-8"
        stroke="#fff9ed"
        strokeWidth="8"
        fill="none"
        strokeLinejoin="round"
      />
      <path
        d="m57 158 30-18 5-15 28-3 12-20 25 3 9-15 21 4 23-23 25-8"
        className="showcase-route"
        pathLength={1}
        stroke="#ba4926"
        strokeWidth="3.5"
        fill="none"
        strokeLinejoin="round"
      />
      <circle
        cx="57"
        cy="158"
        r="5.5"
        fill="#fff9ed"
        stroke="#78361f"
        strokeWidth="3"
      />
      <circle
        cx="235"
        cy="63"
        r="6"
        fill="#26251f"
        stroke="#fff9ed"
        strokeWidth="3"
      />
    </svg>
  );
}

export default function EntryShowcase() {
  const stage = useRef<HTMLElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const element = stage.current;
    if (!ready || !element) return;
    let inView = false;
    const sync = () => {
      element.dataset.running = String(inView && !document.hidden);
    };
    const observer = new IntersectionObserver(
      ([entry]) => {
        inView = entry.isIntersecting && entry.intersectionRatio >= 0.15;
        sync();
      },
      { threshold: 0.15 },
    );
    observer.observe(element);
    document.addEventListener("visibilitychange", sync);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
    };
  }, [ready]);

  return (
    <figure
      className="entry-cover"
      ref={stage}
      role="img"
      aria-label={tr("Горный пейзаж, иконка с компасом и экран с картой тропы")}
    >
      <Image {...ridge} alt="" className="showcase-backdrop" aria-hidden />
      <div className="showcase-sheet" aria-hidden>
        <Image
          {...ridge}
          alt=""
          className="showcase-photo"
          loading="eager"
          fetchPriority="high"
          onLoad={() => setReady(true)}
        />
        <RouteIcon />
        <RouteMap />
        <div className="showcase-phone">
          <i />
          <b />
        </div>
      </div>
    </figure>
  );
}
