import { T, t, img } from "../../engine/index.mjs";
import {
  currentQuarterLabel,
  SlideFrame,
  FONT,
  COLORS,
  SlideTitle,
} from "./frame.jsx";

export const SCIENTIFIC_CARDS = [
  {
    badge: t("s05.1"),
    logo: img("s05.img1"),
    logoH: 56,
    date: t("s05.2"),
    body: (
      <>
        <T k="s05.3" strong={<strong />} />
      </>
    ),
  },
  {
    badge: t("s05.4"),
    logo: img("s05.img2"),
    logoH: 64,
    date: t("s05.5"),
    body: (
      <>
        <T k="s05.6" strong={<strong />} />
      </>
    ),
  },
  {
    badge: t("s05.7"),
    centered: true,
    logo: img("s05.img3"),
    logoH: 56,
    date: t("s05.8"),
    body: (
      <>
        <T k="s05.9" strong={<strong />} />
      </>
    ),
  },
];

export function ScientificCard({ badge, logo, logoH, date, body, centered }) {
  return (
    <div
      style={{
        width: 834,
        position: "relative",
        display: "flex",
        flexDirection: "column",
        gap: 19,

        ...(centered ? { gridColumn: "1 / -1", justifySelf: "center" } : {}),
      }}
    >
      {}
      <div
        style={{
          background: COLORS.orange,
          padding: "8px 16px",
          alignSelf: "flex-start",
          minWidth: 580,
        }}
      >
        <span
          style={{
            fontFamily: FONT.mono,

            fontSize: 26,
            letterSpacing: "-0.06em",
            lineHeight: 1.0,
            color: COLORS.white,
            whiteSpace: "nowrap",
          }}
        >
          {badge}
        </span>
      </div>
      {}
      <div
        style={{
          border: `1px solid ${COLORS.ink}`,

          height: 100,
          padding: "0 36px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          background: "rgba(255, 255, 255, 0.4)",
        }}
      >
        <img
          src={logo}
          alt=""
          style={{ height: logoH, width: "auto", maxWidth: 320 }}
        />
        <span
          style={{
            fontFamily: FONT.mono,
            fontSize: 26,
            letterSpacing: "-0.06em",
            color: COLORS.ink,
          }}
        >
          {date}
        </span>
      </div>
      {}
      <div
        style={{
          border: `1px solid ${COLORS.ink}`,
          borderTop: "none",

          marginTop: -19,
          padding: "20px 36px",
          minHeight: 170,
          fontFamily: FONT.sans,
          fontSize: 22,
          lineHeight: 1.45,
          color: COLORS.ink,
          opacity: "1",
          background: "rgba(255, 255, 255, 0.4)",
        }}
      >
        {body}
      </div>
    </div>
  );
}

export function Slide05() {
  return (
    <SlideFrame page={5} label={t("s05.10")} bg={COLORS.snow}>
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: `url('${img("s02.img1")}') center/cover no-repeat`,
          opacity: 0.55,
        }}
      />
      <SlideTitle>
        <T k="s05.11" />
      </SlideTitle>
      <div
        style={{
          position: "absolute",
          left: 96,
          top: 190,
          right: 96,
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: "28px 60px",
        }}
      >
        {SCIENTIFIC_CARDS.map((c, i) => (
          <ScientificCard key={i} {...c} />
        ))}
      </div>
      <div
        style={{
          position: "absolute",
          left: 96,
          right: 96,
          bottom: 40,
          textAlign: "center",
          fontFamily: FONT.sans,
          fontSize: 11,
          lineHeight: 1.4,
          color: COLORS.graphite,
        }}
      >
        <T k="s05.12" />
      </div>
    </SlideFrame>
  );
}

export function FundColumn({
  side,
  chipBg,
  chipColor,
  chipBorder,
  title,
  subtitle,
  rows,
  callout,
  calloutDark,
}) {
  const left = side === "left" ? 96 : 1024;
  return (
    <div style={{ position: "absolute", left, top: 248, width: 800 }}>
      {}
      <div
        style={{
          display: "inline-block",
          background: chipBg,
          color: chipColor,
          border: chipBorder,
          fontFamily: FONT.mono,
          fontSize: 76,
          letterSpacing: "-0.05em",
          lineHeight: 1.0,
          padding: chipBg === "transparent" ? "6px 0" : "8px 20px",
        }}
      >
        {title}
      </div>
      <div
        style={{
          marginTop: 14,
          fontFamily: FONT.mono,
          fontSize: 28,
          letterSpacing: "-0.03em",
          color: COLORS.ink,
          opacity: 0.85,
        }}
      >
        {subtitle}
      </div>

      {}
      <div
        style={{
          marginTop: 44,
          borderTop: `1px solid ${COLORS.ink}`,
        }}
      >
        {rows.map(([label, value]) => (
          <div
            key={label}
            style={{
              display: "grid",
              gridTemplateColumns: "1fr auto",
              alignItems: "baseline",
              padding: "16px 0",
              borderBottom: `1px solid ${COLORS.ink}33`,
            }}
          >
            <div
              style={{
                fontFamily: FONT.mono,
                fontSize: 18,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: COLORS.ink,
                opacity: 0.7,
              }}
            >
              {label}
            </div>
            <div
              style={{
                fontFamily: FONT.mono,
                fontSize: 32,
                letterSpacing: "-0.03em",
                color: COLORS.ink,
                fontWeight: 500,
              }}
            >
              {value}
            </div>
          </div>
        ))}
      </div>

      {}
      <div
        style={{
          marginTop: 48,
          padding: "26px 30px",
          background: calloutDark ? COLORS.orange : "rgba(255,255,255,0.9)",
          border: calloutDark ? "none" : `1px solid ${COLORS.ink}33`,
          fontFamily: FONT.sans,
          fontSize: 25,
          lineHeight: 1.45,
          color: calloutDark ? COLORS.white : COLORS.ink,
          maxWidth: 760,
        }}
      >
        {callout}
      </div>
    </div>
  );
}

export function Slide06() {
  return (
    <SlideFrame page={6} label={t("s06.1")} bg={COLORS.snow}>
      {}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: `url('${img("s01.img1")}') center/cover no-repeat`,
          opacity: 0.3,
          filter: "grayscale(1) contrast(1.05)",
        }}
      />
      {}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "linear-gradient(180deg, rgba(245,242,237,0.55) 0%, rgba(245,242,237,0.78) 100%)",
        }}
      />
      <SlideTitle>
        <T k="s06.2" />
      </SlideTitle>

      {}
      <div
        style={{
          position: "absolute",
          left: 960,
          top: 248,
          bottom: 168,
          width: 1,
          background: COLORS.ink,
          opacity: 0.35,
        }}
      />

      {}
      <FundColumn
        side="left"
        chipBg="transparent"
        chipColor={COLORS.ink}
        chipBorder="none"
        title={t("s06.3")}
        subtitle={t("s06.4")}
        rows={[
          [t("s06.5"), t("s06.6")],
          [t("s06.7"), t("s06.8")],
          [t("s06.9"), t("s06.22")],
          [t("s06.10"), t("s06.11")],
        ]}
        callout={
          <>
            <T
              k="s06.12"
              currentQuarterLabel={currentQuarterLabel()}
              strong={<strong />}
            />
          </>
        }
        calloutDark={false}
      />

      {}
      <FundColumn
        side="right"
        chipBg={COLORS.orange}
        chipColor={COLORS.white}
        chipBorder="none"
        title={t("s06.13")}
        subtitle={t("s06.23", { currentQuarterLabel: currentQuarterLabel() })}
        rows={[
          [t("s06.14"), t("s06.15")],
          [t("s06.16"), t("s06.17")],
          [t("s06.18"), t("s06.19")],
          [t("s06.20"), t("s06.24")],
        ]}
        callout={
          <>
            <T k="s06.21" strong={<strong />} />
          </>
        }
        calloutDark={true}
      />
    </SlideFrame>
  );
}

export const FUND_I_HEADERS = [
  t("s07.1"),
  t("s07.2"),
  t("s07.3"),
  t("s07.4"),
  t("s07.5"),
  t("s07.6"),
];

export const FUND_I_ROWS = [
  [
    t("s07.7"),
    t("s07.8"),
    t("s07.9"),
    t("s07.10"),
    t("s07.11"),
    t("s07.12"),
    t("s07.13"),
  ],
  [
    t("s07.14"),
    t("s07.15"),
    t("s07.16"),
    t("s07.17"),
    t("s07.18"),
    t("s07.19"),
    t("s07.20"),
  ],
  [
    t("s07.21"),
    t("s07.22"),
    t("s07.23"),
    t("s07.24"),
    t("s07.25"),
    t("s07.26"),
    t("s07.27"),
  ],
  [
    t("s07.28"),
    t("s07.29"),
    t("s07.30"),
    t("s07.31"),
    t("s07.32"),
    t("s07.33"),
    t("s07.34"),
  ],
  [
    t("s07.35"),
    t("s07.36"),
    t("s07.37"),
    t("s07.38"),
    t("s07.39"),
    t("s07.40"),
    t("s07.41"),
  ],
  [
    t("s07.42"),
    t("s07.43"),
    t("s07.44"),
    t("s07.45"),
    t("s07.46"),
    "—",
    t("s07.47"),
  ],
  [
    t("s07.48"),
    t("s07.49"),
    t("s07.50"),
    t("s07.51"),
    t("s07.52"),
    t("s07.53"),
    t("s07.54"),
  ],
  [
    t("s07.55"),
    t("s07.56"),
    t("s07.57"),
    t("s07.58"),
    t("s07.59"),
    t("s07.60"),
    t("s07.61"),
  ],
  [
    t("s07.62"),
    t("s07.63"),
    t("s07.64"),
    t("s07.65"),
    t("s07.66"),
    t("s07.67"),
    t("s07.68"),
  ],
  [
    t("s07.69"),
    t("s07.70"),
    t("s07.71"),
    t("s07.72"),
    t("s07.73"),
    t("s07.74"),
    t("s07.75"),
  ],
  [
    t("s07.76"),
    t("s07.77"),
    t("s07.78"),
    t("s07.79"),
    t("s07.80"),
    t("s07.81"),
    t("s07.82"),
  ],
  [
    t("s07.83"),
    t("s07.84"),
    t("s07.85"),
    t("s07.86"),
    t("s07.87"),
    t("s07.88"),
    t("s07.89"),
  ],
  [
    t("s07.90"),
    t("s07.91"),
    t("s07.92"),
    t("s07.93"),
    t("s07.94"),
    t("s07.95"),
    t("s07.96"),
  ],
];

export function FundITable({ rows }) {
  return (
    <div>
      {}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "2fr 0.75fr 0.8fr 0.9fr 0.5fr 1.7fr",
          background: COLORS.paper,
          border: `1px solid ${COLORS.fog}`,
          padding: "8px 18px",
          alignItems: "center",
          columnGap: 12,
        }}
      >
        {FUND_I_HEADERS.map((h, i) => (
          <div
            key={i}
            style={{
              fontFamily: FONT.sans,
              fontSize: 14,
              color: COLORS.ink,
              fontWeight: 500,
              whiteSpace: "pre-line",
              lineHeight: 1.15,
              textTransform: "uppercase",
              letterSpacing: "0.04em",
            }}
          >
            {h}
          </div>
        ))}
      </div>
      {}
      {rows.map((row, idx) => (
        <div
          key={idx}
          style={{
            display: "grid",
            gridTemplateColumns: "2fr 0.75fr 0.8fr 0.9fr 0.5fr 1.7fr",
            borderLeft: `1px solid ${COLORS.fog}`,
            borderRight: `1px solid ${COLORS.fog}`,
            borderBottom: `1px solid ${COLORS.fog}`,
            padding: "8px 18px",
            alignItems: "center",
            background:
              idx % 2 ? "rgba(224,225,235,0.5)" : "rgba(255,255,255,0.5)",
            columnGap: 12,
          }}
        >
          {}
          <div>
            <div
              style={{
                fontFamily: FONT.sans,
                fontSize: 16,
                color: COLORS.ink,
                fontWeight: 600,
                lineHeight: 1.15,
              }}
            >
              {row[0]}
            </div>
            <div
              style={{
                fontFamily: FONT.sans,
                fontSize: 13,
                color: COLORS.graphite,
                lineHeight: 1.2,
                marginTop: 2,
              }}
            >
              {row[1]}
            </div>
          </div>
          {row.slice(2).map((c, i) => (
            <div
              key={i}
              style={{
                fontFamily: FONT.sans,
                fontSize: i === 4 ? 13 : 16,
                color: COLORS.ink,
                lineHeight: 1.25,
              }}
            >
              {c}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

export function Slide07() {
  return (
    <SlideFrame page={7} label={t("s07.97")} bg={COLORS.snow}>
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: `url('${img("s02.img1")}') center/cover no-repeat`,
          opacity: 0.45,
        }}
      />
      {}
      <SlideTitle style={{ fontSize: 72, top: 56 }}>
        <T k="s07.98" />
      </SlideTitle>
      <div
        style={{
          position: "absolute",
          left: 96,
          top: 128,
          fontFamily: FONT.mono,
          fontSize: 18,
          letterSpacing: "-0.04em",
          color: COLORS.ink,
          textTransform: "uppercase",
        }}
      >
        <T k="s07.99" />
      </div>
      <div
        style={{
          position: "absolute",
          right: 96,
          top: 128,
          fontFamily: FONT.mono,
          fontSize: 18,
          letterSpacing: "-0.04em",
          color: COLORS.ink,
          textTransform: "uppercase",
        }}
      >
        <T k="s07.100" />
      </div>

      {}
      <div
        style={{
          position: "absolute",
          left: 96,
          top: 182,
          right: 96,
          display: "flex",
          flexDirection: "column",
        }}
      >
        <FundITable rows={FUND_I_ROWS} />
        <div
          style={{
            alignSelf: "flex-end",
            marginTop: 20,
            fontFamily: FONT.mono,
            fontSize: 12,
            letterSpacing: "-0.04em",
            color: COLORS.ink,
          }}
        >
          <T k="s07.101" />
        </div>
      </div>

      {}
      <div
        style={{
          position: "absolute",
          left: 96,
          right: 96,
          bottom: 40,
          textAlign: "center",
          fontFamily: FONT.sans,
          fontSize: 10,
          lineHeight: 1.4,
          color: COLORS.graphite,
        }}
      >
        <T k="s07.102" />
      </div>
    </SlideFrame>
  );
}
