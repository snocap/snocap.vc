// Builds a partner's contact card (vCard 3.0) from src/data/team.ts at build
// time, with their headshot embedded, so a change to the team data or a
// headshot updates the card on the next build.
import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import type { TeamMember } from "data/team";
import { strings } from "data/strings";

const ORG = "SNØCAP";
const PHOTO_SIZE = 400;

// vCard text values escape backslash, comma, semicolon and newline.
const escape = (value: string) =>
  value
    .replace(/\\/g, "\\\\")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;")
    .replace(/\r?\n/g, "\\n");

// Lines are folded at 75 octets; a continuation line starts with a space.
// Splits on UTF-8 byte length without breaking a multi-byte character.
const fold = (line: string) => {
  const out: string[] = [];
  let current = "";
  let bytes = 0;
  for (const char of line) {
    const size = Buffer.byteLength(char);
    const limit = out.length === 0 ? 75 : 74;
    if (bytes + size > limit) {
      out.push(current);
      current = "";
      bytes = 0;
    }
    current += char;
    bytes += size;
  }
  out.push(current);
  return out.join("\r\n ");
};

// The headshot as a square JPEG, base64: embedded so contacts apps keep the
// photo (they ignore photos given by URL).
export async function headshotJpeg(member: TeamMember) {
  const file = path.join(process.cwd(), "public", member.image);
  const jpeg = await sharp(await readFile(file))
    .rotate()
    .resize(PHOTO_SIZE, PHOTO_SIZE, { fit: "cover", position: "attention" })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 80, mozjpeg: true, progressive: false })
    .toBuffer();
  return jpeg.toString("base64");
}

export const cardUrl = (member: TeamMember) =>
  `${strings.canonicalUrl}/card/${member.slug}`;

export async function buildVCard(member: TeamMember) {
  const parts = member.name.trim().split(/\s+/);
  const family = parts.length > 1 ? parts.pop()! : "";
  const given = parts.join(" ");

  const lines = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `N:${escape(family)};${escape(given)};;;`,
    `FN:${escape(member.name)}`,
    `ORG:${escape(ORG)}`,
    `TITLE:${escape(member.title)}`,
  ];
  if (member.phone) lines.push(`TEL;TYPE=CELL:${member.phone}`);
  if (member.email) lines.push(`EMAIL;TYPE=WORK:${member.email}`);
  lines.push(
    `URL;TYPE=WORK:${strings.canonicalUrl}`,
    // a labelled second URL shows as "LinkedIn" on iOS and Android alike
    `item1.URL:${member.linkedinUrl}`,
    "item1.X-ABLabel:LinkedIn",
    `PHOTO;ENCODING=b;TYPE=JPEG:${await headshotJpeg(member)}`,
    `SOURCE:${cardUrl(member)}.vcf`,
    "END:VCARD",
  );
  return lines.map(fold).join("\r\n") + "\r\n";
}
