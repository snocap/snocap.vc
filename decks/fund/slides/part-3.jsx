import { T, t, img, data } from "../../engine/index.mjs";
import { SlideFrame, FONT, COLORS, SlideTitle } from "./frame.jsx";

export const TEAM = [
  {
    name: t("s08.1"),
    role: t("s08.2"),
    tagline: t("s08.3"),
    photo: img("s08.img1"),
    linkedin: t("s08.4"),
    bio: t("s08.5"),
  },
  {
    name: t("s08.6"),
    role: t("s08.7"),
    tagline: t("s08.8"),
    photo: img("s08.img2"),
    linkedin: t("s08.9"),
    bio: t("s08.10"),
  },
  {
    name: t("s08.11"),
    role: t("s08.12"),
    tagline: t("s08.13"),
    photo: img("s08.img3"),
    linkedin: t("s08.14"),
    bio: t("s08.15"),
  },
];

export function Slide08() {
  return (
    <SlideFrame page={9} label={t("s08.16")} bg={COLORS.snow}>
      <SlideTitle>
        <T k="s08.17" />
      </SlideTitle>
      <div
        style={{
          position: "absolute",
          left: 96,
          top: 200,
          fontFamily: FONT.mono,
          fontSize: 22,
          letterSpacing: "-0.04em",
          color: COLORS.graphite,
          textTransform: "uppercase",
        }}
      >
        <T k="s08.18" />
      </div>

      {}
      <div
        style={{
          position: "absolute",
          left: 96,
          top: 280,
          right: 96,
          display: "grid",
          gridTemplateColumns: "1fr 1fr 1fr",
          gap: 32,
        }}
      >
        {TEAM.map((p) => (
          <div
            key={p.name}
            style={{ display: "flex", flexDirection: "column", gap: 16 }}
          >
            <div
              style={{
                width: "100%",
                aspectRatio: "1 / 1",
                background: `url('${p.photo}') center/cover no-repeat ${COLORS.cloud}`,
                filter: "grayscale(0.15) contrast(1.02)",
              }}
            />
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                fontFamily: FONT.mono,
                fontSize: 32,
                letterSpacing: "-0.04em",
                color: COLORS.ink,
                lineHeight: 1.05,
              }}
            >
              <span style={{ flex: 1 }}>{p.name}</span>
              <a
                href={p.linkedin}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#0A66C2",
                  textDecoration: "none",
                  flexShrink: 0,
                }}
                aria-label={t("s08.19", { name: p.name })}
              >
                <svg
                  viewBox="0 0 24 24"
                  width="22"
                  height="22"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M20.45 20.45h-3.55v-5.57c0-1.33-.02-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.94v5.67H9.36V9h3.41v1.56h.05c.47-.9 1.63-1.85 3.36-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12zM7.12 20.45H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.72v20.56C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.72V1.72C24 .77 23.2 0 22.22 0z" />
                </svg>
              </a>
            </div>
            <div
              style={{
                fontFamily: FONT.mono,
                fontSize: 18,
                letterSpacing: "-0.02em",
                background: COLORS.orange,
                color: COLORS.white,
                padding: "2px 8px",
                alignSelf: "flex-start",
                textTransform: "uppercase",
                marginTop: -8,
              }}
            >
              {p.role}
            </div>
            <div
              style={{
                fontFamily: FONT.sans,
                fontSize: 18,
                fontStyle: "italic",
                lineHeight: 1.4,
                color: COLORS.ink,
                marginTop: -4,
              }}
            >
              {p.tagline}
            </div>
          </div>
        ))}
      </div>
    </SlideFrame>
  );
}

export function Slide09() {
  const Logo = ({ src, alt, h = 56, maxW = "100%" }) => (
    <div
      style={{
        height: h,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        width: "100%",
      }}
    >
      <img
        src={src}
        alt={alt}
        style={{ maxHeight: h, maxWidth: maxW, objectFit: "contain" }}
      />
    </div>
  );

  return (
    <SlideFrame page={10} label={t("s09.1")} bg={COLORS.snow}>
      <SlideTitle>
        <T k="s09.2" />
      </SlideTitle>

      {}
      <div style={{ position: "absolute", left: 96, top: 240, width: 800 }}>
        <Section title={t("s09.3")}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 24,
              padding: "28px 32px",
              alignItems: "center",
            }}
          >
            <Logo h={72} alt={t("s09.4")} src={img("s09.img1")} />
            <Logo h={72} alt={t("s09.5")} src={img("s09.img2")} />
          </div>
        </Section>

        <Section title={t("s09.6")}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr 1fr 1fr",
              gap: 16,
              padding: "24px 24px",
              alignItems: "center",
            }}
          >
            <Logo h={56} alt={t("s09.7")} src={img("s09.img3")} />
            <Logo h={48} alt={t("s09.8")} src={img("s09.img4")} />
            <Logo h={64} alt={t("s09.9")} src={img("s09.img5")} />
            <Logo h={48} alt={t("s09.10")} src={img("s09.img6")} />
          </div>
        </Section>

        <Section title={t("s09.11")}>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "20px 24px",
              padding: "24px 24px",
              justifyContent: "center",
              alignItems: "center",
            }}
          >
            <div
              style={{
                flex: "0 0 calc(33.333% - 16px)",
                display: "flex",
                justifyContent: "center",
              }}
            >
              <Logo h={56} alt={t("s09.12")} src={img("s09.img7")} />
            </div>
            <div
              style={{
                flex: "0 0 calc(33.333% - 16px)",
                display: "flex",
                justifyContent: "center",
              }}
            >
              <Logo h={56} alt={t("s09.13")} src={img("s09.img8")} />
            </div>
            <div
              style={{
                flex: "0 0 calc(33.333% - 16px)",
                display: "flex",
                justifyContent: "center",
              }}
            >
              <Logo h={56} alt={t("s09.14")} src={img("s09.img9")} />
            </div>
            <div
              style={{
                flex: "0 0 calc(33.333% - 16px)",
                display: "flex",
                justifyContent: "center",
              }}
            >
              <Logo h={48} alt={t("s09.15")} src={img("s09.img10")} />
            </div>
            <div
              style={{
                flex: "0 0 calc(33.333% - 16px)",
                display: "flex",
                justifyContent: "center",
              }}
            >
              <Logo h={56} alt={t("s09.16")} src={img("s09.img11")} />
            </div>
            <div
              style={{
                flex: "0 0 calc(33.333% - 16px)",
                display: "flex",
                justifyContent: "center",
              }}
            >
              <Logo h={48} alt={t("s09.17")} src={img("s09.img12")} />
            </div>
          </div>
        </Section>
      </div>

      {}
      <div style={{ position: "absolute", left: 928, top: 240, width: 880 }}>
        <Section title={t("s09.18")}>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "20px 24px",
              padding: "32px 32px",
              justifyContent: "center",
              alignItems: "center",
            }}
          >
            {[
              {
                src: img("s09.img13"),
                alt: t("s09.19"),
                h: 84,
              },
              { src: img("s09.img14"), alt: t("s09.20"), h: 80 },
              { src: img("s09.img15"), alt: t("s09.21"), h: 80 },
              { src: img("s09.img16"), alt: t("s09.22"), h: 84 },
              { src: img("s09.img17"), alt: t("s09.23"), h: 80 },
              { src: img("s09.img18"), alt: t("s09.24"), h: 88 },
              { src: img("s09.img19"), alt: t("s09.25"), h: 80 },
              { src: img("s09.img20"), alt: t("s09.26"), h: 80 },
              { src: img("s09.img21"), alt: t("s09.27"), h: 80 },
              { src: img("s09.img22"), alt: t("s09.28"), h: 84 },
              { src: img("s09.img23"), alt: t("s09.29"), h: 80 },
              {
                src: img("s09.img24"),
                alt: t("s09.30"),
                h: 84,
              },
            ].map((logo) => (
              <div
                key={logo.src}
                style={{
                  flex: "0 0 calc(33.333% - 16px)",
                  display: "flex",
                  justifyContent: "center",
                }}
              >
                <Logo h={logo.h} alt={logo.alt} src={logo.src} />
              </div>
            ))}
          </div>
        </Section>
      </div>

      <div
        style={{
          position: "absolute",
          left: 96,
          right: 96,
          bottom: 56,
          textAlign: "center",
          fontFamily: FONT.sans,
          fontSize: 11,
          lineHeight: 1.4,
          color: COLORS.graphite,
        }}
      >
        <T k="s09.31" />
      </div>
    </SlideFrame>
  );
}

export function Section({ title, children }) {
  return (
    <div style={{ marginBottom: 24 }}>
      <div
        style={{
          background: COLORS.paper,
          border: `1px solid ${COLORS.fog}`,
          borderBottom: "none",
          padding: "12px 24px",
          fontFamily: FONT.mono,
          fontSize: 18,
          letterSpacing: "-0.04em",
          color: COLORS.ink,
          textTransform: "uppercase",
          textAlign: "center",
        }}
      >
        {title}
      </div>
      <div
        style={{ border: `1px solid ${COLORS.fog}`, background: COLORS.white }}
      >
        {children}
      </div>
    </div>
  );
}

export const BREAKTHROUGH_GRID = [
  [t("s10.1"), data("s10.n1"), data("s10.n2"), data("s10.n3"), false],
  [t("s10.2"), data("s10.n4"), data("s10.n5"), data("s10.n6"), false],
  [t("s10.3"), data("s10.n7"), data("s10.n8"), data("s10.n9"), false],
  [t("s10.4"), data("s10.n10"), data("s10.n11"), data("s10.n12"), true],
  [t("s10.5"), data("s10.n13"), data("s10.n14"), data("s10.n15"), false],
  [t("s10.6"), data("s10.n16"), data("s10.n17"), data("s10.n18"), false],
  [t("s10.7"), data("s10.n19"), data("s10.n20"), data("s10.n21"), false],
  [t("s10.8"), data("s10.n22"), data("s10.n23"), data("s10.n24"), false],
  [t("s10.9"), data("s10.n25"), data("s10.n26"), data("s10.n27"), false],

  [t("s10.10"), data("s10.n28"), data("s10.n29"), data("s10.n30"), false],
  [t("s10.11"), data("s10.n31"), data("s10.n32"), data("s10.n33"), false],
  [t("s10.12"), data("s10.n34"), data("s10.n35"), data("s10.n36"), false],
  [t("s10.13"), data("s10.n37"), data("s10.n38"), data("s10.n39"), false],
  [t("s10.14"), data("s10.n40"), data("s10.n41"), data("s10.n42"), true],
  [t("s10.15"), data("s10.n43"), data("s10.n44"), data("s10.n45"), false],
  [t("s10.16"), data("s10.n46"), data("s10.n47"), data("s10.n48"), false],
  [t("s10.17"), data("s10.n49"), data("s10.n50"), data("s10.n51"), false],
  [t("s10.18"), data("s10.n52"), data("s10.n53"), data("s10.n54"), false],

  [t("s10.19"), data("s10.n55"), data("s10.n56"), data("s10.n57"), false],
  [t("s10.20"), data("s10.n58"), data("s10.n59"), data("s10.n60"), false],
  [t("s10.21"), data("s10.n61"), data("s10.n62"), data("s10.n63"), false],
  [t("s10.22"), data("s10.n64"), data("s10.n65"), data("s10.n66"), false],
  [t("s10.23"), data("s10.n67"), data("s10.n68"), data("s10.n69"), true],
  [t("s10.24"), data("s10.n70"), data("s10.n71"), data("s10.n72"), false],
  [t("s10.25"), data("s10.n73"), data("s10.n74"), data("s10.n75"), false],
];

export function Slide10() {
  return (
    <SlideFrame page={11} label={t("s10.26")} dark={true} bg={COLORS.black}>
      {}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: `url('${img("s10.img1")}') center/cover no-repeat`,
          opacity: 0.4,
        }}
      />
      {}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "radial-gradient(ellipse at center, rgba(0,0,0,0) 0%, rgba(0,0,0,0.5) 80%)",
        }}
      />

      <SlideTitle style={{ color: COLORS.snow }}>
        <T k="s10.27" />
      </SlideTitle>

      {}
      <div style={{ position: "absolute", inset: 0 }}>
        {BREAKTHROUGH_GRID.map(([label, x, y, size, isPill], i) => (
          <div
            key={i}
            style={{
              position: "absolute",
              left: `${x}%`,
              top: `${y}%`,
              transform: "translate(-50%, -50%)",
              background: isPill ? COLORS.orange : "rgba(20,20,20,0.85)",
              color: COLORS.white,
              padding: isPill ? "12px 28px" : "8px 16px",
              fontFamily: isPill ? FONT.mono : FONT.sans,
              fontWeight: isPill ? 400 : 400,
              fontSize: size,
              letterSpacing: isPill ? "-0.04em" : "-0.005em",
              lineHeight: 1.15,
              whiteSpace: "pre-line",
              textAlign: "center",
              border: isPill ? "none" : "1px solid rgba(255,255,255,0.12)",
              textTransform: isPill ? "uppercase" : "none",
            }}
          >
            {label}
          </div>
        ))}
      </div>

      <div
        style={{
          position: "absolute",
          left: 96,
          right: 96,
          bottom: 56,
          textAlign: "center",
          fontFamily: FONT.sans,
          fontSize: 11,
          lineHeight: 1.4,
          color: "rgba(255,255,255,0.6)",
        }}
      >
        <T k="s10.28" />
      </div>
    </SlideFrame>
  );
}

export function Slide11() {
  return (
    <SlideFrame page={12} label={t("s11.1")} bg={COLORS.snow}>
      {}
      <div
        style={{
          position: "absolute",
          left: 96,
          top: 96,
          fontFamily: FONT.mono,
          fontSize: 22,
          letterSpacing: "-0.04em",
          background: COLORS.orange,
          color: COLORS.white,
          padding: "4px 12px",
          textTransform: "uppercase",
        }}
      >
        <T k="s11.2" />
      </div>

      {}
      <div
        style={{
          position: "absolute",
          left: 96,
          top: 160,
          fontFamily: FONT.mono,
          fontSize: 96,
          fontWeight: 400,
          lineHeight: 1.0,
          letterSpacing: "-0.05em",
          color: COLORS.ink,
          textTransform: "uppercase",
        }}
      >
        <T k="s11.3" />
      </div>

      <div
        style={{
          position: "absolute",
          left: 840,
          top: 188,
          fontFamily: FONT.sans,
          fontSize: 26,
          fontWeight: 500,
          color: COLORS.ink,
          lineHeight: 1.3,
          maxWidth: 1100,
        }}
      >
        <T k="s11.4" />
      </div>

      {}
      <CaseStudyGrid
        stages={[
          {
            stage: t("s11.5"),
            body: t("s11.6"),
          },
          {
            stage: t("s11.7"),
            body: t("s11.8"),
          },
          {
            stage: t("s11.9"),
            body: t("s11.10"),
          },
          {
            stage: t("s11.11"),
            body: t("s11.12"),
          },
          {
            stage: t("s11.13"),
            body: t("s11.14"),
          },
        ]}
        photoBottomLeft={img("s11.img1")}
        photoBottomLeftAspect="16 / 9"
        photoTopRight={img("s11.img2")}
        placeholder={t("s11.15")}
      />

      <div
        style={{
          position: "absolute",
          left: 96,
          right: 96,
          bottom: 56,
          textAlign: "center",
          fontFamily: FONT.sans,
          fontSize: 11,
          lineHeight: 1.4,
          color: COLORS.graphite,
        }}
      >
        <T k="s11.16" />
      </div>
    </SlideFrame>
  );
}

export function Slide12() {
  return (
    <SlideFrame page={13} label={t("s12.1")} bg={COLORS.snow}>
      {}
      <div
        style={{
          position: "absolute",
          left: 96,
          top: 96,
          fontFamily: FONT.mono,
          fontSize: 22,
          letterSpacing: "-0.04em",
          background: COLORS.orange,
          color: COLORS.white,
          padding: "4px 12px",
          textTransform: "uppercase",
        }}
      >
        <T k="s12.2" />
      </div>

      {}
      <div
        style={{
          position: "absolute",
          left: 96,
          top: 160,
          fontFamily: FONT.mono,
          fontSize: 96,
          fontWeight: 400,
          lineHeight: 1.0,
          letterSpacing: "-0.05em",
          color: COLORS.ink,
          textTransform: "uppercase",
        }}
      >
        <T k="s12.3" />
      </div>

      <div
        style={{
          position: "absolute",
          left: 620,
          top: 188,
          fontFamily: FONT.sans,
          fontSize: 26,
          fontWeight: 500,
          color: COLORS.ink,
          lineHeight: 1.3,
          maxWidth: 1100,
        }}
      >
        <T k="s12.4" />
      </div>

      {}
      <CaseStudyGrid
        stages={[
          {
            stage: t("s12.5"),
            body: t("s12.6"),
          },
          {
            stage: t("s12.7"),
            body: t("s12.8"),
          },
          {
            stage: t("s12.9"),
            body: t("s12.10"),
          },
          {
            stage: t("s12.11"),
            body: t("s12.12"),
          },
          {
            stage: t("s12.13"),
            body: t("s12.14"),
          },
        ]}
        photoBottomLeft={img("s12.img1")}
        photoTopRight={img("s12.img2")}
        placeholder={t("s12.15")}
      />

      <div
        style={{
          position: "absolute",
          left: 96,
          right: 96,
          bottom: 56,
          textAlign: "center",
          fontFamily: FONT.sans,
          fontSize: 11,
          lineHeight: 1.4,
          color: COLORS.graphite,
        }}
      >
        <T k="s12.16" />
      </div>
    </SlideFrame>
  );
}

export function CaseStudyGrid({
  stages,
  photoTopRight,
  photoBottomLeft,
  placeholder,
  photoBottomLeftAspect,
}) {
  const Arrow = () => (
    <div
      style={{
        flex: "0 0 auto",
        width: 48,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        color: COLORS.orange,
        fontFamily: FONT.mono,
        fontSize: 36,
        fontWeight: 400,
        lineHeight: 1,
      }}
    >
      <svg
        width="48"
        height="20"
        viewBox="0 0 48 20"
        fill="none"
        stroke={COLORS.orange}
        strokeWidth="2"
        strokeDasharray="6 4"
      >
        <line x1="0" y1="10" x2="38" y2="10" />
        <polyline points="32,4 42,10 32,16" fill="none" />
      </svg>
    </div>
  );

  const cell = (s, i) => (
    <div
      key={i}
      style={{
        flex: "1 1 0",
        minWidth: 0,
        border: `1px solid ${COLORS.ink}`,
        display: "flex",
        flexDirection: "column",
        background: COLORS.white,
      }}
    >
      <div
        style={{
          borderBottom: `1px solid ${COLORS.ink}`,
          padding: "12px 16px",
          fontFamily: FONT.mono,
          fontSize: 20,
          textAlign: "center",
          letterSpacing: "-0.04em",
          color: COLORS.ink,
          textTransform: "uppercase",
        }}
      >
        {s.stage}
      </div>
      <div
        style={{
          padding: "20px 22px",
          fontFamily: FONT.sans,
          fontSize: 16,
          lineHeight: 1.45,
          color: COLORS.ink,
          flex: "1 1 auto",
        }}
      >
        {s.body}
      </div>
    </div>
  );

  const photo = (src, alt) => (
    <div
      style={{
        flex: "1 1 0",
        border: `2px solid ${COLORS.orange}`,
        background: src
          ? `url('${src}') center/cover no-repeat`
          : `repeating-linear-gradient(45deg, ${COLORS.cloud}, ${COLORS.cloud} 10px, ${COLORS.fog} 10px, ${COLORS.fog} 20px)`,
        minHeight: 280,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        color: COLORS.graphite,
        fontFamily: FONT.mono,
        fontSize: 14,
      }}
    >
      {!src && (alt || t("common.4"))}
    </div>
  );

  return (
    <div
      style={{
        position: "absolute",
        left: 96,
        right: 96,
        top: 320,
        bottom: 140,
        display: "flex",
        flexDirection: "column",
        gap: 40,
      }}
    >
      {}
      <div
        style={{
          flex: "0 0 auto",
          display: "flex",
          flexDirection: "row",
          alignItems: "stretch",
          gap: 0,
        }}
      >
        {stages.flatMap((s, i) =>
          i === 0 ? [cell(s, i)] : [<Arrow key={`a${i}`} />, cell(s, i)],
        )}
      </div>

      {}
      <div
        style={{
          flex: "1 1 auto",
          minHeight: 240,
          display: "flex",
          flexDirection: "row",
          gap: 48,
        }}
      >
        <div
          style={{
            flex: photoBottomLeftAspect ? "0 0 auto" : "0 0 662px",
            aspectRatio: photoBottomLeftAspect || undefined,
            display: "flex",
          }}
        >
          {photo(photoBottomLeft, placeholder)}
        </div>
        <div style={{ flex: "1 1 auto", display: "flex" }}>
          {photo(photoTopRight, placeholder)}
        </div>
      </div>
    </div>
  );
}
