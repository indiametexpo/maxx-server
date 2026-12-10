import 'dotenv/config';
import * as fs from 'fs';
import * as path from 'path';
import * as bcrypt from 'bcryptjs';
import {
  EmploymentType,
  PostStatus,
  Prisma,
  PrismaClient,
} from '@prisma/client';

const prisma = new PrismaClient();

interface RawRelatedPost {
  slug?: string;
}

interface RawNewsEntry {
  slug: string;
  title: string;
  metaTitle?: string;
  description?: string;
  badge?: string;
  dateIso: string;
  dateFormatted?: string;
  image?: string;
  excerpt?: string;
  body: Prisma.InputJsonValue;
  relatedPosts?: RawRelatedPost[];
}

interface JobSeedData {
  slug: string;
  title: string;
  department: string;
  location: string;
  employmentType: EmploymentType;
  workplaceType: string;
  salaryRange: string;
  summary: string;
  description: string;
  requirements: string[];
  benefits: string[];
  applyEmail: string;
  isActive: boolean;
  featured: boolean;
  publishedAt: Date;
}

const JOB_SEEDS: JobSeedData[] = [
  {
    slug: 'senior-experiential-project-manager',
    title: 'Senior Experiential Project Manager',
    department: 'Project Delivery',
    location: 'London / Hertfordshire, UK',
    employmentType: EmploymentType.FULL_TIME,
    workplaceType: 'Hybrid',
    salaryRange: '£55,000 – £68,000',
    summary:
      'Lead end-to-end delivery of global exhibitions, brand activations, and flagship conference environments for enterprise B2B and technology clients.',
    description:
      'As Senior Experiential Project Manager at Rapiergroup, you will own full project lifecycle delivery from brief interrogation and creative scoping through technical production, supplier coordination, and onsite build across international venues.\n\nYou will partner closely with Creative Directors, 3D Designers, Account Directors, and our live event technology specialists to turn ambitious concepts into seamless, sustainable delegate experiences.',
    requirements: [
      '5+ years managing international exhibitions, conferences, or large-scale brand experiences',
      'Strong commercial acumen with experience owning multi-six-figure production budgets and schedules',
      'Hands-on knowledge of European and global venue regulations, H&S compliance, and sustainability standards',
      'Proven leadership managing cross-functional creative, technical, and onsite build teams',
    ],
    benefits: [
      'Employee-owned business culture with shared long-term success',
      'Hybrid working across our Hertfordshire studio and London client hubs',
      '25 days annual leave plus bank holidays and festive closure',
      'Private healthcare, enhanced pension contributions, and international travel opportunities',
    ],
    applyEmail: 'careers@rapiergroup.com',
    isActive: true,
    featured: true,
    publishedAt: new Date('2026-10-01T09:00:00Z'),
  },
  {
    slug: 'lead-3d-spatial-exhibition-designer',
    title: 'Lead 3D & Spatial Exhibition Designer',
    department: 'Creative & 3D Design',
    location: 'Hertfordshire / Remote UK',
    employmentType: EmploymentType.FREELANCE,
    workplaceType: 'Remote / Studio',
    salaryRange: '£375 – £475 / day',
    summary:
      'Conceive human-centred architectural stands, interactive zones, and sustainable modular environments for global trade shows and congresses.',
    description:
      'We are looking for an imaginative Lead 3D & Spatial Designer to craft standout physical environments for upcoming international programmes.\n\nYou will translate brand narratives into tactile, accessible spaces—balancing spatial storytelling, sustainable material palettes, lighting mood, and seamless integration of digital touchpoints.',
    requirements: [
      'Expert proficiency in Cinema 4D, Vectorworks, or Rhino alongside V-Ray / Octane / Unreal rendering',
      'Portfolio demonstrating bespoke exhibition stands, conferences, or experiential interiors at scale',
      'Strong grasp of modular build systems, structural feasibility, and sustainable fabrication materials',
      'Confident presenting design rationale and visual walkthroughs to senior agency and client stakeholders',
    ],
    benefits: [
      'Flexible studio and remote collaboration with our senior creative team',
      'Long-term rolling programme opportunities across flagship European and US shows',
      'Dedicated technical detailing and CAD production support',
    ],
    applyEmail: 'careers@rapiergroup.com',
    isActive: true,
    featured: true,
    publishedAt: new Date('2026-09-24T09:00:00Z'),
  },
  {
    slug: 'event-technology-solutions-architect',
    title: 'Event Technology & Digital Ecosystem Specialist',
    department: 'Event Technology',
    location: 'London, UK',
    employmentType: EmploymentType.CONTRACT,
    workplaceType: 'Hybrid',
    salaryRange: '£50,000 – £62,000 pro rata',
    summary:
      'Architect and deliver connected registration, mobile app, live engagement, and real-time analytics ecosystems for high-volume live events.',
    description:
      'Join our Event Technology practice to design and deploy intuitive digital journeys that support delegates without getting in the way of human connection.\n\nFrom multi-stream registration and onsite check-in hardware to custom booking platforms and live operational dashboards, you will ensure every digital touchpoint works resiliently in demanding live environments.',
    requirements: [
      '3+ years delivering enterprise event technology stacks (registration, badging, event apps, API integrations)',
      'Experience configuring live telemetry, attendance analytics, and onsite contingency workflows',
      'Ability to translate complex client operational requirements into clear technical specifications',
      'Availability for occasional onsite technical leadership at UK and European venues',
    ],
    benefits: [
      'Direct collaboration with bespoke software engineering and live production teams',
      'Exposure to flagship high-volume programmes including national consumer and B2B ecosystems',
      'Flexible hybrid schedule and competitive contract renewal pathways',
    ],
    applyEmail: 'careers@rapiergroup.com',
    isActive: true,
    featured: false,
    publishedAt: new Date('2026-09-15T09:00:00Z'),
  },
  {
    slug: 'b2b-content-communications-executive',
    title: 'B2B Content & Communications Executive',
    department: 'Marketing & Communications',
    location: 'Hertfordshire, UK',
    employmentType: EmploymentType.PART_TIME,
    workplaceType: 'Hybrid',
    salaryRange: '£32,000 – £38,000 FTE',
    summary:
      'Shape Rapiergroup’s editorial voice across case studies, industry insights, award submissions, and multi-channel B2B campaigns.',
    description:
      'As B2B Content & Communications Executive, you will work alongside leadership and client services to capture the stories behind our global work.\n\nYou will interview subject-matter experts, craft thoughtful insight articles, manage award entries, and elevate our digital presence across web and LinkedIn.',
    requirements: [
      'Proven B2B copywriting and editorial experience within creative, experiential, or B2B agency environments',
      'Sharp interviewing and storytelling skills able to distil technical event delivery into compelling narratives',
      'Experience managing CMS publishing workflows, LinkedIn campaigns, and SEO metadata best practices',
    ],
    benefits: [
      'Flexible 3- or 4-day working week tailored around your schedule',
      'Supportive, collaborative employee-owned studio environment',
      'Personal development budget and mentorship from senior leadership',
    ],
    applyEmail: 'careers@rapiergroup.com',
    isActive: true,
    featured: false,
    publishedAt: new Date('2026-09-05T09:00:00Z'),
  },
];

async function seedAdminUser(): Promise<void> {
  const email = (process.env.ADMIN_EMAIL || 'admin@rapiergroup.com')
    .trim()
    .toLowerCase();
  const password = process.env.ADMIN_PASSWORD || 'MaxxAdmin2026!';
  const passwordHash = await bcrypt.hash(password, 10);

  await prisma.adminUser.upsert({
    where: { email },
    update: {
      passwordHash,
      name: 'MAXX Admin',
      role: 'ADMIN',
    },
    create: {
      email,
      passwordHash,
      name: 'MAXX Admin',
      role: 'ADMIN',
    },
  });

  console.log(`Seeded AdminUser: ${email}`);
}

async function seedNewsPosts(): Promise<number> {
  const newsPath = process.env.NEWS_SEED_PATH
    ? path.resolve(process.env.NEWS_SEED_PATH)
    : path.resolve(__dirname, '../../maxx-app/src/data/news.json');

  const raw = fs.readFileSync(newsPath, 'utf-8');
  const entries = JSON.parse(raw) as RawNewsEntry[];

  const batchSize = 10;
  for (let i = 0; i < entries.length; i += batchSize) {
    const batch = entries.slice(i, i + batchSize);
    await Promise.all(
      batch.map((entry, batchIdx) => {
        const index = i + batchIdx;
        const badge = entry.badge || 'NEWS';
        const relatedSlugs = Array.isArray(entry.relatedPosts)
          ? entry.relatedPosts
              .map((r) => r.slug)
              .filter((s): s is string => typeof s === 'string' && s.length > 0)
          : [];

        const data = {
          title: entry.title,
          metaTitle: entry.metaTitle || entry.title,
          metaDescription: entry.description || entry.excerpt || '',
          badge,
          category: badge,
          author: 'Rapiergroup',
          coverImage: entry.image || null,
          excerpt: entry.excerpt || '',
          body: entry.body,
          publishedAt: new Date(entry.dateIso),
          dateFormatted: entry.dateFormatted || null,
          status: PostStatus.PUBLISHED,
          featured: index === 0,
          relatedSlugs,
        };

        return prisma.newsPost.upsert({
          where: { slug: entry.slug },
          update: data,
          create: {
            slug: entry.slug,
            ...data,
          },
        });
      }),
    );
  }

  console.log(`Seeded ${entries.length} NewsPost records`);
  return entries.length;
}

async function seedJobPostings(): Promise<number> {
  for (const job of JOB_SEEDS) {
    await prisma.jobPosting.upsert({
      where: { slug: job.slug },
      update: {
        title: job.title,
        department: job.department,
        location: job.location,
        employmentType: job.employmentType,
        workplaceType: job.workplaceType,
        salaryRange: job.salaryRange,
        summary: job.summary,
        description: job.description,
        requirements: job.requirements,
        benefits: job.benefits,
        applyEmail: job.applyEmail,
        isActive: job.isActive,
        featured: job.featured,
        publishedAt: job.publishedAt,
      },
      create: job,
    });
  }

  console.log(`Seeded ${JOB_SEEDS.length} JobPosting records`);
  return JOB_SEEDS.length;
}

async function main(): Promise<void> {
  await seedAdminUser();
  await seedNewsPosts();
  await seedJobPostings();
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
