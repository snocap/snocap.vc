export interface TeamMember {
  /** URL slug for the contact card: snocap.vc/card/<slug> */
  slug: string;
  name: string;
  title: string;
  bio: string;
  linkedinUrl: string;
  image: string;
  /** Optional: only put on the public contact card when set */
  email?: string;
  phone?: string;
}

export const team: TeamMember[] = [
  {
    slug: "shrina",
    name: "Shrina Kurani",
    title: "Managing Partner",
    bio: "Mechanical engineer and sustainability scientist with a decade of experience building, investing in, and advocating for frontier climate tech. She invested in early stage, mission driven companies with Better Ventures and built out Republic’s business lines as VP, democratizing access to capital. Shrina ran for United States Congress championing strong climate policy.",
    linkedinUrl: "https://www.linkedin.com/in/shrina-kurani-94a88b56/",
    image: "/assets/team/headshot-shrina.jpeg",
  },
  {
    slug: "nate",
    name: "Nate Salpeter",
    title: "General Partner",
    bio: "Ph.D. Mechanical Engineer with 18 years experience in the climate tech space, including at TerraPower and Kairos Power. He is the co-founder of Sweet Farm, a New York based non-profit incubating food, agriculture, waste, energy, and advanced materials startups through pilots and mentorship support.",
    linkedinUrl: "https://www.linkedin.com/in/nate-salpeter-77145712/",
    image: "/assets/team/headshot-nate.jpeg",
  },
  {
    slug: "jon",
    name: "Jonathan Azoff",
    title: "General Partner",
    bio: "Software engineering leader with over twenty years of experience across social, gaming, real estate, fitness, logistics, and fintech, having built several venture-backed startups and achieved two notable exits to Zillow and Disney. He is the inventor of Goat-2-Meeting (2M+ ARR), the primary architect behind Omni (25M in XRP raised), and formerly led multiple engineering teams at Carta (7B valuation) focused on VC back-office tooling. He brought The 9Zero Climate Innovation Hub to Seattle, and serves as board member and major sponsor across impact organizations like Sweet Farm, Work on Climate and The Climate Film Festival.",
    linkedinUrl: "https://www.linkedin.com/in/jazoff/",
    image: "/assets/team/headshot-jon.jpeg",
    email: "jon@snocap.vc",
    phone: "+18182681340",
  },
  {
    slug: "abby",
    name: "Abigail Albright",
    title: "Founding Venture Partner",
    bio: "Abby is a seasoned investor and product leader with over a decade of experience. She has led product management, business development, and go-to-market strategies for early-stage startups and global franchises. As an investor, Abby has supported seed to Series B venture funds with $2B+ in AUM, backed 35+ startups as a generalist angel, and co-founded an early-stage spatial computing fund. Startups she’s supported have raised over $500M. Abby holds an MBA from The Wharton School and a BA in Neuroscience from UC Berkeley.",
    linkedinUrl: "https://www.linkedin.com/in/abigailalbright/",
    image: "/assets/team/headshot-abby.jpeg",
  },
  {
    slug: "kate",
    name: "Kate Kingen",
    title: "Founding Venture Partner",
    bio: "Kate is a category expert, seasoned senior leader, and finance executive with over a decade of experience. She has led growth companies in the food and DTC consumer industries, managed major governmental organizations, and advised on transactions totaling over $21bn in deal value as an investment banker.",
    linkedinUrl: "https://www.linkedin.com/in/katekingen/",
    image: "/assets/team/headshot-kate.jpeg",
  },
  {
    slug: "kelci",
    name: "Kelci Zile",
    title: "Venture Partner",
    bio: "Kelci Zile is the Director of Venture Community for EnVest and sits on the University of Washington Buerk Center for Entrepreneurship board. She previously led sustainability investments for Madrona Venture Labs and, before that, led sustainability for AWS Marketplace while serving on the Amazon Sustainability Ambassadors Global Board. Her expertise includes the circular economy, supply chain emissions reduction, net-zero planning, and nature-based solutions.",
    linkedinUrl: "https://www.linkedin.com/in/kzile/",
    image: "/assets/team/headshot-kelci.png",
  },
];
