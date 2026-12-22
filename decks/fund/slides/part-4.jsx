import { T, t, img } from "../../engine/index.mjs";
import { SlideFrame, FONT, COLORS, SlideTitle, Highlight } from "./frame.jsx";
import { CaseStudyGrid } from "./part-3.jsx";

export function Slide13() {
  return (
    <SlideFrame page={14} label={t("s13.1")} bg={COLORS.snow}>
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
        <T k="s13.2" />
      </div>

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
        <T k="s13.3" />
      </div>

      <div
        style={{
          position: "absolute",
          left: 940,
          top: 188,
          fontFamily: FONT.sans,
          fontSize: 26,
          fontWeight: 500,
          color: COLORS.ink,
          lineHeight: 1.3,
          maxWidth: 800,
        }}
      >
        <T k="s13.4" />
      </div>

      <CaseStudyGrid
        stages={[
          {
            stage: t("s13.5"),
            body: t("s13.6"),
          },
          {
            stage: t("s13.7"),
            body: t("s13.8"),
          },
          {
            stage: t("s13.9"),
            body: t("s13.10"),
          },
          {
            stage: t("s13.11"),
            body: t("s13.12"),
          },
          {
            stage: t("s13.13"),
            body: t("s13.14"),
          },
        ]}
        photoTopRight={img("s13.img1")}
        photoBottomLeft={img("s13.img2")}
        placeholder={t("s13.15")}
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
        <T k="s13.16" />
      </div>
    </SlideFrame>
  );
}

export function Slide14() {
  const Field = ({ label, value, mono = true }) => (
    <div>
      <div
        style={{
          fontFamily: FONT.mono,
          fontSize: 16,
          letterSpacing: "-0.03em",
          color: "rgba(255,255,255,0.6)",
          textTransform: "uppercase",
          marginBottom: 4,
        }}
      >
        {label}
      </div>
      <div
        style={{
          fontFamily: mono ? FONT.mono : FONT.sans,
          fontSize: 36,
          letterSpacing: "-0.04em",
          color: COLORS.snow,
          lineHeight: 1.0,
        }}
      >
        {value}
      </div>
    </div>
  );

  const SectionHeading = ({ children }) => (
    <div
      style={{
        fontFamily: FONT.mono,
        fontSize: 32,
        letterSpacing: "-0.04em",
        color: COLORS.snow,
        marginBottom: 18,
      }}
    >
      {children}
    </div>
  );

  const Card = ({ children, style = {} }) => (
    <div
      style={{
        border: "1px solid rgba(255,255,255,0.25)",
        background: "rgba(0,0,0,0.55)",
        backdropFilter: "blur(2px)",
        WebkitBackdropFilter: "blur(2px)",
        padding: "32px 40px",
        ...style,
      }}
    >
      {children}
    </div>
  );

  return (
    <SlideFrame
      page={15}
      label={t("s14.1")}
      dark={true}
      bg={COLORS.black}
      pageLabel={t("s14.2")}
      yearLabel={t("s14.3")}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: `url('${img("s03.img4")}') center/cover no-repeat`,
          opacity: 0.45,
        }}
      />
      <SlideTitle style={{ color: COLORS.snow }}>
        <T k="s14.4" />
      </SlideTitle>

      {}
      <div
        style={{
          position: "absolute",
          left: 96,
          top: 240,
          width: 720,
          display: "flex",
          flexDirection: "column",
          gap: 36,
        }}
      >
        <div>
          <SectionHeading>
            <T k="s14.5" />
          </SectionHeading>
          <Card>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                rowGap: 32,
                columnGap: 40,
              }}
            >
              <Field label={t("s14.6")} value={t("s14.7")} />
              <Field label={t("s14.8")} value={t("s14.9")} />
              <Field label={t("s14.10")} value={t("s14.11")} />
              <Field label={t("s14.12")} value={t("s14.13")} />
            </div>
          </Card>
        </div>

        <div>
          <SectionHeading>
            <T k="s14.14" />
          </SectionHeading>
          <Card>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                columnGap: 40,
                rowGap: 28,
              }}
            >
              <Field label={t("s14.15")} value={t("s14.16")} mono={true} />
              <Field label={t("s14.17")} value={t("s14.18")} mono={true} />
              <Field label={t("s14.19")} value={t("s14.20")} mono={true} />
              <Field label={t("s14.21")} value={t("s14.22")} mono={true} />
            </div>
          </Card>
        </div>
      </div>

      {}
      <div
        style={{
          position: "absolute",
          left: 856,
          top: 240,
          right: 96,
        }}
      >
        <SectionHeading>
          <T k="s14.23" />
        </SectionHeading>
        <Card>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              rowGap: 36,
              columnGap: 56,
            }}
          >
            <Field label={t("s14.24")} value={t("s14.25")} />
            <Field label={t("s14.26")} value={t("s14.27")} />
            <Field label={t("s14.28")} value={t("s14.29")} />
            <Field label={t("s14.30")} value={t("s14.31")} />
            <Field label={t("s14.32")} value={t("s14.33")} />
            <Field label={t("s14.34")} value={t("s14.35")} />
            <Field
              label={t("s14.36")}
              value={
                <>
                  <T
                    k="s14.37"
                    sup={<sup style={{ fontSize: 18, color: COLORS.orange }} />}
                  />
                </>
              }
            />
            <Field label={t("s14.38")} value={t("s14.39")} />
          </div>
        </Card>
        <div
          style={{
            marginTop: 14,
            fontFamily: FONT.sans,
            fontSize: 14,
            color: "rgba(255,255,255,0.55)",
            textAlign: "right",
          }}
        >
          <T k="s14.40" span={<span style={{ color: COLORS.orange }} />} />
        </div>
      </div>
    </SlideFrame>
  );
}

export function Slide15() {
  return (
    <SlideFrame
      page={16}
      label={t("s15.1")}
      dark={true}
      bg={COLORS.black}
      pageLabel={t("s15.2")}
      yearLabel={t("s15.3")}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: `url('${img("s03.img4")}') center/cover no-repeat`,
          opacity: 0.45,
        }}
      />

      {}
      <div
        style={{
          position: "absolute",
          left: 96,
          bottom: 220,
          right: 96,
        }}
      >
        <div
          style={{
            fontFamily: FONT.mono,
            fontSize: 160,
            fontWeight: 400,
            lineHeight: 0.95,
            letterSpacing: "-0.06em",
            color: COLORS.snow,
            textTransform: "uppercase",
          }}
        >
          <T k="s15.4" />
        </div>

        <div
          style={{
            marginTop: 36,
            maxWidth: 1100,
            fontFamily: FONT.sans,
            fontSize: 30,
            fontWeight: 300,
            lineHeight: 1.4,
            color: "rgba(255,255,255,0.9)",
          }}
        >
          <a
            href={`mailto:${t("s15.7")}`}
            style={{ color: "inherit", textDecoration: "none" }}
          >
            <T k="s15.5" highlight={<Highlight />} />
          </a>
        </div>
      </div>

      {}
      <img
        src={img("s01.img2")}
        alt={t("s15.6")}
        style={{
          position: "absolute",
          right: 96,
          top: 80,
          height: 56,
          width: "auto",
        }}
      />
    </SlideFrame>
  );
}
