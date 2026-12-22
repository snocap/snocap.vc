import React from "react";
import { T, t } from "../../engine/index.mjs";

export function currentQuarterLabel() {
  const d = new Date();
  return `${d.getFullYear()} Q${Math.floor(d.getMonth() / 3) + 1}`;
}

export function SlideFrame({
  children,
  page = 1,
  totalPages = 16,
  dark = false,
  showFooter = true,
  showCorners = true,
  bg,
  pageLabel,
  label,
  yearLabel = currentQuarterLabel(),
  showLeftCaption = true,
}) {
  const ink = dark ? "#FFFFFF" : "#181818";
  const subInk = dark ? "rgba(255,255,255,0.7)" : "#181818";
  return (
    <section
      data-screen-label={`${String(page).padStart(2, "0")} ${label || t("common.1")}`}
      style={{
        position: "relative",
        width: 1920,
        height: 1080,
        overflow: "hidden",
        background: bg || (dark ? "#181818" : "#F9F9F9"),
        color: ink,
        fontFamily: "'Inter', sans-serif",
        boxShadow: "0 5px 20px rgba(0,0,0,0.10), 0 0 3px rgba(0,0,0,0.30)",
      }}
    >
      {children}

      {}
      {showCorners && <BracketCorners color={ink} />}

      {}
      {showLeftCaption && (
        <div
          style={{
            position: "absolute",
            left: 24,
            top: 80,
            fontFamily: "'Fira Mono', monospace",
            fontSize: 12,
            letterSpacing: "-0.04em",
            color: subInk,
            writingMode: "vertical-rl",
            transform: "rotate(180deg)",
            textTransform: "uppercase",
            lineHeight: 1.4,
          }}
        >
          <T k="common.2" />
        </div>
      )}

      {}
      {showFooter && (
        <div
          style={{
            position: "absolute",
            left: 24,
            bottom: 80,
            fontFamily: "'Fira Mono', monospace",
            fontSize: 12,
            letterSpacing: "-0.04em",
            color: subInk,
            textTransform: "uppercase",
            writingMode: "vertical-rl",
            transform: "rotate(180deg)",
            lineHeight: 1.4,
          }}
        >
          {pageLabel || t("common.3")}
          <br />
          {yearLabel}
        </div>
      )}
    </section>
  );
}

export function BracketCorners({ color = "#181818" }) {
  const len = 32;
  const inset = 28;
  const stroke = 1;
  const c = {
    position: "absolute",
    background: color,
  };
  return (
    <React.Fragment>
      {}
      <div
        style={{ ...c, left: inset, top: inset, width: len, height: stroke }}
      />
      <div
        style={{ ...c, left: inset, top: inset, width: stroke, height: len }}
      />
      {}
      <div
        style={{ ...c, right: inset, top: inset, width: len, height: stroke }}
      />
      <div
        style={{ ...c, right: inset, top: inset, width: stroke, height: len }}
      />
      {}
      <div
        style={{ ...c, left: inset, bottom: inset, width: len, height: stroke }}
      />
      <div
        style={{ ...c, left: inset, bottom: inset, width: stroke, height: len }}
      />
      {}
      <div
        style={{
          ...c,
          right: inset,
          bottom: inset,
          width: len,
          height: stroke,
        }}
      />
      <div
        style={{
          ...c,
          right: inset,
          bottom: inset,
          width: stroke,
          height: len,
        }}
      />
    </React.Fragment>
  );
}

export const SLIDE_TYPE = {
  title: 64,
  titleLg: 72,
  titleXL: 96,
  h2: 48,
  h3: 36,
  h4: 30,
  body: 26,
  bodyLg: 32,
  small: 22,
  caption: 14,
  mono: 22,
};

export const FONT = {
  mono: "'Fira Mono', 'Andale Mono', monospace",
  sans: "'Inter', sans-serif",
};

export const COLORS = {
  ink: "#181818",
  black: "#000000",
  graphite: "#434343",
  stone: "#9F9F9F",
  mist: "#BDBDBD",
  fog: "#D9D9D9",
  cloud: "#E0E1EB",
  snow: "#F9F9F9",
  paper: "#F6F6F6",
  white: "#FFFFFF",
  orange: "#F15800",
  orangeDark: "#C24600",
};

export function SlideTitle({ children, dark = false, style }) {
  return (
    <h1
      style={{
        position: "absolute",
        left: 96,
        top: 96,
        fontFamily: FONT.mono,
        fontSize: SLIDE_TYPE.title,
        fontWeight: 400,
        letterSpacing: "-0.04em",
        lineHeight: 1.0,
        color: dark ? COLORS.white : COLORS.ink,
        margin: 0,
        textTransform: "uppercase",
        ...style,
      }}
    >
      {children}
    </h1>
  );
}

export function Highlight({ children, dark = false, style }) {
  return (
    <span
      style={{
        background: COLORS.orange,
        color: COLORS.white,
        padding: "0.05em 0.2em",
        boxDecorationBreak: "clone",
        WebkitBoxDecorationBreak: "clone",
        ...style,
      }}
    >
      {children}
    </span>
  );
}
