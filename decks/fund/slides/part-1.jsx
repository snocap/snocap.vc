import React from "react";
import { T, t, img, data } from "../../engine/index.mjs";
import {
  currentQuarterLabel,
  SlideFrame,
  FONT,
  COLORS,
  SlideTitle,
  Highlight,
} from "./frame.jsx";

export function Slide01() {
  return (
    <SlideFrame
      page={1}
      label={t("s01.1")}
      totalPages={16}
      bg={COLORS.snow}
      showLeftCaption={false}
      showFooter={false}
      showCorners={false}
    >
      {}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: `url('${img("s01.img1")}') center/cover no-repeat`,
          filter: "grayscale(1)",
          opacity: 1,
        }}
      />
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "linear-gradient(180deg, rgba(249,249,249,0.0) 0%, rgba(249,249,249,0.85) 70%, rgba(249,249,249,1) 100%)",
        }}
      />

      {}
      <img
        src={img("s01.img2")}
        alt={t("s01.2")}
        style={{
          position: "absolute",
          left: 96,
          bottom: 220,
          width: 1100,
          height: "auto",
          zIndex: 2,
        }}
      />

      {}
      <div
        style={{
          position: "absolute",
          left: 100,
          bottom: 160,
          fontFamily: FONT.mono,
          fontSize: 30,
          letterSpacing: "-0.04em",
          color: COLORS.ink,
          textTransform: "uppercase",
        }}
      >
        <T k="s01.3" currentQuarterLabel={currentQuarterLabel()} />
      </div>

      {}
      <div
        style={{
          position: "absolute",
          right: 96,
          top: 96,
          fontFamily: FONT.mono,
          fontSize: 16,
          letterSpacing: "-0.04em",
          color: COLORS.ink,
          textTransform: "uppercase",
          textAlign: "right",
        }}
      >
        <T k="s01.4" />
      </div>

      {}
      <div
        style={{
          position: "absolute",
          right: 96,
          bottom: 160,
          fontFamily: FONT.sans,
          fontWeight: 300,
          fontSize: 26,
          letterSpacing: "-0.01em",
          lineHeight: 1.3,
          color: COLORS.graphite,
          textAlign: "right",
          maxWidth: 540,
        }}
      >
        <br />
        <br />
      </div>

      {}
      {false && (
        <div
          style={{
            position: "absolute",
            left: 96,
            right: 96,
            bottom: 100,
            height: 1,
            background: COLORS.ink,
            opacity: 0.3,
          }}
        />
      )}
    </SlideFrame>
  );
}

export const DISCLAIMER_TEXT = t("s02.1");

export function Slide02() {
  return (
    <SlideFrame page={2} label={t("s02.2")} bg={COLORS.snow}>
      {}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: `url('${img("s02.img1")}') center/cover no-repeat`,
          opacity: 0.5,
        }}
      />
      <SlideTitle style={{ left: 168, top: 108 }}>
        <T k="s02.3" />
      </SlideTitle>
      <div
        style={{
          position: "absolute",
          left: 168,
          top: 216,
          width: 1584,
          height: 820,
          fontFamily: FONT.sans,
          fontSize: 14,
          lineHeight: "19px",
          color: COLORS.graphite,
          fontWeight: 400,
          whiteSpace: "pre-wrap",
        }}
      >
        {DISCLAIMER_TEXT}
      </div>
    </SlideFrame>
  );
}

export function Slide03() {
  const photos = [
    {
      src: img("s03.img1"),
      alt: t("s03.1"),
    },
    { src: img("s03.img2"), alt: t("s03.2") },
    { src: img("s03.img3"), alt: t("s03.3") },
  ];

  return (
    <SlideFrame page={3} label={t("s03.4")} dark={true} bg={COLORS.black}>
      {}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: `url('${img("s03.img4")}') center/cover no-repeat`,
          opacity: 0.55,
        }}
      />
      {}
      <div
        style={{
          position: "absolute",
          right: 96,
          top: 108,
          fontFamily: FONT.mono,
          fontSize: 22,
          letterSpacing: "-0.04em",
          color: "rgba(255,255,255,0.55)",
          textTransform: "uppercase",
        }}
      >
        <T k="s03.5" />
      </div>

      {}
      <div
        style={{
          position: "absolute",
          right: 96,
          left: 96,
          top: 220,
          textAlign: "right",
          fontFamily: FONT.mono,
          fontSize: 50,
          fontWeight: 400,
          lineHeight: 1.35,
          letterSpacing: "-0.04em",
          color: COLORS.snow,
          textTransform: "uppercase",
        }}
      >
        <div style={{ color: "rgba(255,255,255,0.65)", fontSize: 40 }}>
          <T
            k="s03.6"
            highlight={<Highlight />}
            sup={
              <sup
                style={{
                  fontSize: "0.5em",
                  marginLeft: 2,
                  color: "rgba(255,255,255,0.55)",
                }}
              />
            }
          />
        </div>
        <div style={{ marginTop: 28, color: COLORS.snow }}>
          <T k="s03.7" highlight={<Highlight />} highlight2={<Highlight />} />
        </div>
      </div>

      {}
      <div
        style={{
          position: "absolute",
          right: 96,
          bottom: 64,
          fontFamily: FONT.mono,
          fontSize: 13,
          letterSpacing: "-0.02em",
          color: "rgba(255,255,255,0.45)",
          textTransform: "none",
        }}
      >
        <T
          k="s03.8"
          sup={<sup style={{ fontSize: "0.85em", marginRight: 4 }} />}
        />
      </div>

      {}
      <div
        style={{
          position: "absolute",
          left: 96,
          right: 96,
          bottom: 120,
          display: "grid",
          gridTemplateColumns: "1fr 1fr 1fr",
          gap: 28,
        }}
      >
        {photos.map((p) => (
          <PhotoCorners key={p.src} src={p.src} alt={p.alt} height={345} />
        ))}
      </div>
    </SlideFrame>
  );
}

export function PhotoCorners({ src, alt, height = 280, color = COLORS.snow }) {
  const len = 22;
  const stroke = 2;
  const c = { position: "absolute", background: color };
  return (
    <div style={{ position: "relative", width: "100%", height }}>
      <div
        role="img"
        aria-label={alt}
        style={{
          position: "absolute",
          inset: 0,
          background: `url('${src}') center/cover no-repeat`,
        }}
      />

      {}
      <div style={{ ...c, left: 0, top: 0, width: len, height: stroke }} />
      <div style={{ ...c, left: 0, top: 0, width: stroke, height: len }} />
      <div style={{ ...c, right: 0, top: 0, width: len, height: stroke }} />
      <div style={{ ...c, right: 0, top: 0, width: stroke, height: len }} />
      <div style={{ ...c, left: 0, bottom: 0, width: len, height: stroke }} />
      <div style={{ ...c, left: 0, bottom: 0, width: stroke, height: len }} />
      <div style={{ ...c, right: 0, bottom: 0, width: len, height: stroke }} />
      <div style={{ ...c, right: 0, bottom: 0, width: stroke, height: len }} />
    </div>
  );
}

export const DEALFLOW_SOURCES = [
  { label: t("s04.1"), pct: data("s04.n1") },
  { label: t("s04.2"), pct: data("s04.n2"), highlight: true },
  { label: t("s04.3"), pct: data("s04.n3"), highlight: true },
  { label: t("s04.4"), pct: data("s04.n4") },
  { label: t("s04.5"), pct: data("s04.n5") },
];

export const DEALFLOW_PULLED = t("s04.6");

export const ADVANTAGES = [
  {
    n: "1",
    title: t("s04.7"),
    img: img("s04.img1"),
    objectPosition: "center 18%",
  },
  {
    n: "2",
    title: t("s04.8"),
    chart: DEALFLOW_SOURCES,
  },
  {
    n: "3",
    title: t("s04.9"),
    img: img("s04.img2"),

    objectPosition: "center calc(27% - 20px)",
  },
  {
    n: "4",
    title: t("s04.10"),
    img: img("s04.img3"),
    objectPosition: "center",
  },
  {
    n: "5",
    title: t("s04.11"),
    img: img("s04.img4"),
    objectPosition: "center",
  },
  {
    n: "6",
    title: t("s04.12"),
    img: img("s04.img5"),

    objectPosition: "center",
    fit: "contain",
  },
];

export const FILM_HOLE = 24;

export const FILM_HOLE_COUNT = 7;

export const FILM_BAR = "#242f44";

export const FILM_HOLE_COLOR = "#3d4e6b";

export function FilmPillar() {
  return (
    <div
      style={{
        flex: "1 1 0",
        minWidth: 0,
        height: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "space-evenly",
      }}
    >
      {Array.from({ length: FILM_HOLE_COUNT }, (_, i) => (
        <span
          key={i}
          style={{
            display: "block",
            width: FILM_HOLE,
            height: FILM_HOLE,
            borderRadius: 4,
            background: FILM_HOLE_COLOR,
          }}
        />
      ))}
    </div>
  );
}

export function FilmStrip({ src, objectPosition }) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "stretch",
        background: FILM_BAR,
      }}
    >
      <FilmPillar />
      <img
        src={src}
        alt=""
        style={{
          flex: "0 0 auto",
          height: "100%",
          width: "auto",
          maxWidth: "100%",
          objectFit: "contain",
          objectPosition,
          display: "block",
          filter: "grayscale(0.15)",
        }}
      />
      <FilmPillar />
    </div>
  );
}

export function DealflowChart({ rows, pulled }) {
  const max = Math.max(...rows.map((r) => r.pct));
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        boxSizing: "border-box",
        padding: "22px 26px 18px",
        background: COLORS.snow,
        color: COLORS.ink,
        display: "flex",
        flexDirection: "column",
        fontFamily: FONT.mono,
      }}
    >
      <div
        style={{
          fontSize: 11,
          letterSpacing: "0.04em",
          textTransform: "uppercase",
          color: COLORS.graphite,
        }}
      >
        <T k="s04.13" />
      </div>
      <div
        style={{
          flex: 1,
          display: "grid",
          gridTemplateColumns: "auto 1fr 48px",
          alignItems: "center",
          columnGap: 18,
          marginTop: 10,
        }}
      >
        {rows.map((r) => {
          const color = r.highlight ? COLORS.orange : COLORS.ink;
          return (
            <React.Fragment key={r.label}>
              <span style={{ fontSize: 16, color }}>{r.label}</span>
              <span
                style={{
                  display: "block",
                  height: 12,
                  background: COLORS.fog,
                }}
              >
                <span
                  style={{
                    display: "block",
                    height: "100%",
                    width: `${(r.pct / max) * 100}%`,
                    background: r.highlight ? COLORS.orange : COLORS.graphite,
                  }}
                />
              </span>
              <span style={{ fontSize: 16, color, textAlign: "right" }}>
                {r.pct}%
              </span>
            </React.Fragment>
          );
        })}
      </div>
      <div
        style={{
          fontSize: 9,
          letterSpacing: "0.04em",
          textTransform: "uppercase",
          color: COLORS.stone,
          textAlign: "right",
        }}
      >
        <T k="s04.14" pulled={pulled} />
      </div>
    </div>
  );
}

export function Slide04() {
  return (
    <SlideFrame page={4} label={t("s04.15")} dark={true} bg={COLORS.black}>
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: `url('${img("s03.img4")}') center/cover no-repeat`,
          opacity: 0.45,
        }}
      />
      <SlideTitle style={{ color: COLORS.snow }}>
        <T k="s04.16" />
      </SlideTitle>
      <div
        style={{
          position: "absolute",
          left: 72,
          right: 72,
          top: 200,
          bottom: 46,
          display: "grid",
          gridTemplateColumns: "1fr 1fr 1fr",
          gridTemplateRows: "1fr 1fr",
          gap: "24px 24px",
        }}
      >
        {ADVANTAGES.map((a) => (
          <div
            key={a.n}
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 10,
              color: COLORS.snow,
              height: "100%",
              minHeight: 0,
            }}
          >
            <div
              style={{
                border: `1px solid ${COLORS.mist}`,
                padding: "14px 24px",
                display: "grid",
                gridTemplateColumns: "48px 1fr",
                alignItems: "center",
                gap: 16,

                height: 82,
                boxSizing: "border-box",
              }}
            >
              <span
                style={{
                  fontFamily: FONT.mono,
                  fontSize: 42,
                  lineHeight: 1,
                  fontWeight: 400,
                  color: COLORS.snow,
                }}
              >
                {a.n}
              </span>
              <span
                style={{
                  fontFamily: FONT.mono,

                  fontSize: 20,
                  lineHeight: 1.1,
                  letterSpacing: "-0.04em",
                  color: COLORS.snow,
                  whiteSpace: "pre-line",
                  textTransform: "uppercase",
                  borderLeft: `1px solid ${COLORS.mist}`,
                  paddingLeft: 14,
                }}
              >
                {a.title}
              </span>
            </div>
            <div
              style={{
                flex: 1,
                minHeight: 0,
                overflow: "hidden",
                border: `1px solid ${COLORS.mist}`,
              }}
            >
              {a.chart ? (
                <DealflowChart rows={a.chart} pulled={DEALFLOW_PULLED} />
              ) : a.fit === "contain" ? (
                <FilmStrip src={a.img} objectPosition={a.objectPosition} />
              ) : (
                <img
                  src={a.img}
                  alt=""
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    objectPosition: a.objectPosition,
                    display: "block",
                    filter: "grayscale(0.15)",
                  }}
                />
              )}
            </div>
          </div>
        ))}
      </div>
    </SlideFrame>
  );
}
