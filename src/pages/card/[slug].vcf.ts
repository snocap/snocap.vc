// snocap.vc/card/<slug>.vcf: a partner's contact card, rendered at build time.
import type { APIRoute, GetStaticPaths } from "astro";
import { team, type TeamMember } from "data/team";
import { buildVCard } from "utils/vcard";

export const getStaticPaths = (() =>
  team.map((member) => ({
    params: { slug: member.slug },
    props: { member },
  }))) satisfies GetStaticPaths;

export const GET: APIRoute<{ member: TeamMember }> = async ({ props }) =>
  new Response(await buildVCard(props.member), {
    headers: {
      "Content-Type": "text/vcard; charset=utf-8",
      "Content-Disposition": `attachment; filename="${props.member.slug}.vcf"`,
    },
  });
