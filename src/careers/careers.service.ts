import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EmploymentType, JobPosting, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateJobPostingInput,
  UpdateJobPostingInput,
} from './careers.inputs';
import { JobPostingModel, PaginatedJobPostings } from './careers.types';

function safeDecodeSlug(slug: string): string {
  try {
    return decodeURIComponent(slug);
  } catch {
    return slug;
  }
}

function slugify(value: string): string {
  const normalized = value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return normalized || `job-${Date.now()}`;
}

@Injectable()
export class CareersService {
  constructor(private readonly prisma: PrismaService) {}

  private toModel(job: JobPosting): JobPostingModel {
    return {
      id: job.id,
      slug: job.slug,
      title: job.title,
      department: job.department,
      location: job.location,
      employmentType: job.employmentType,
      workplaceType: job.workplaceType,
      salaryRange: job.salaryRange ?? null,
      summary: job.summary,
      description: job.description,
      requirements: job.requirements ?? [],
      benefits: job.benefits ?? [],
      applyUrl: job.applyUrl ?? null,
      applyEmail: job.applyEmail ?? null,
      isActive: job.isActive,
      featured: job.featured,
      publishedAt: job.publishedAt,
      closingDate: job.closingDate ?? null,
      createdAt: job.createdAt,
      updatedAt: job.updatedAt,
    };
  }

  async jobPostings(params: {
    employmentType?: EmploymentType;
    department?: string;
    search?: string;
    page?: number;
    pageSize?: number;
  }): Promise<PaginatedJobPostings> {
    const page = Math.max(1, params.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 50));

    const where: Prisma.JobPostingWhereInput = {
      isActive: true,
    };

    if (params.employmentType) {
      where.employmentType = params.employmentType;
    }

    if (params.department && params.department.trim().length > 0) {
      where.department = {
        equals: params.department.trim(),
        mode: 'insensitive',
      };
    }

    if (params.search && params.search.trim().length > 0) {
      const q = params.search.trim();
      where.OR = [
        { title: { contains: q, mode: 'insensitive' } },
        { department: { contains: q, mode: 'insensitive' } },
        { location: { contains: q, mode: 'insensitive' } },
        { summary: { contains: q, mode: 'insensitive' } },
      ];
    }

    const [total, items] = await Promise.all([
      this.prisma.jobPosting.count({ where }),
      this.prisma.jobPosting.findMany({
        where,
        orderBy: [
          { featured: 'desc' },
          { publishedAt: 'desc' },
          { id: 'desc' },
        ],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      items: items.map((job) => this.toModel(job)),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async jobPosting(slug: string): Promise<JobPostingModel | null> {
    const trimmed = slug.trim();
    const decoded = safeDecodeSlug(trimmed);
    const candidates = Array.from(new Set([trimmed, decoded]));

    const job = await this.prisma.jobPosting.findFirst({
      where: {
        isActive: true,
        slug: { in: candidates },
      },
    });

    return job ? this.toModel(job) : null;
  }

  async jobDepartments(): Promise<string[]> {
    const rows = await this.prisma.jobPosting.findMany({
      where: { isActive: true },
      distinct: ['department'],
      select: { department: true },
      orderBy: { department: 'asc' },
    });

    return rows.map((row) => row.department);
  }

  async adminJobPostings(params: {
    page?: number;
    pageSize?: number;
    isActive?: boolean;
    search?: string;
  }): Promise<PaginatedJobPostings> {
    const page = Math.max(1, params.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 50));

    const where: Prisma.JobPostingWhereInput = {};

    if (typeof params.isActive === 'boolean') {
      where.isActive = params.isActive;
    }

    if (params.search && params.search.trim().length > 0) {
      const q = params.search.trim();
      where.OR = [
        { title: { contains: q, mode: 'insensitive' } },
        { slug: { contains: q, mode: 'insensitive' } },
        { department: { contains: q, mode: 'insensitive' } },
        { location: { contains: q, mode: 'insensitive' } },
        { summary: { contains: q, mode: 'insensitive' } },
      ];
    }

    const [total, items] = await Promise.all([
      this.prisma.jobPosting.count({ where }),
      this.prisma.jobPosting.findMany({
        where,
        orderBy: [
          { featured: 'desc' },
          { publishedAt: 'desc' },
          { id: 'desc' },
        ],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      items: items.map((job) => this.toModel(job)),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async adminJobPosting(id: string): Promise<JobPostingModel | null> {
    const job = await this.prisma.jobPosting.findUnique({
      where: { id },
    });

    return job ? this.toModel(job) : null;
  }

  async createJobPosting(
    input: CreateJobPostingInput,
  ): Promise<JobPostingModel> {
    const slug = input.slug ? input.slug.trim() : slugify(input.title);

    const existing = await this.prisma.jobPosting.findUnique({
      where: { slug },
      select: { id: true },
    });

    if (existing) {
      throw new ConflictException(
        `A job posting with slug "${slug}" already exists`,
      );
    }

    try {
      const created = await this.prisma.jobPosting.create({
        data: {
          slug,
          title: input.title.trim(),
          department: input.department.trim(),
          location: input.location.trim(),
          employmentType: input.employmentType,
          workplaceType: input.workplaceType?.trim() || 'Hybrid',
          salaryRange: input.salaryRange?.trim() || null,
          summary: input.summary.trim(),
          description: input.description.trim(),
          requirements: input.requirements ?? [],
          benefits: input.benefits ?? [],
          applyUrl: input.applyUrl?.trim() || null,
          applyEmail: input.applyEmail?.trim() || null,
          isActive: input.isActive ?? true,
          featured: input.featured ?? false,
          publishedAt: input.publishedAt ?? new Date(),
          closingDate: input.closingDate ?? null,
        },
      });

      return this.toModel(created);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          `A job posting with slug "${slug}" already exists`,
        );
      }
      throw error;
    }
  }

  async updateJobPosting(
    id: string,
    input: UpdateJobPostingInput,
  ): Promise<JobPostingModel> {
    const existing = await this.prisma.jobPosting.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException(`Job posting with id "${id}" not found`);
    }

    const nextSlug =
      typeof input.slug === 'string' && input.slug.trim().length > 0
        ? input.slug.trim()
        : existing.slug;

    if (nextSlug !== existing.slug) {
      const duplicate = await this.prisma.jobPosting.findUnique({
        where: { slug: nextSlug },
        select: { id: true },
      });
      if (duplicate && duplicate.id !== id) {
        throw new ConflictException(
          `A job posting with slug "${nextSlug}" already exists`,
        );
      }
    }

    try {
      const updated = await this.prisma.jobPosting.update({
        where: { id },
        data: {
          ...(typeof input.title === 'string' && {
            title: input.title.trim(),
          }),
          ...(nextSlug !== existing.slug && { slug: nextSlug }),
          ...(typeof input.department === 'string' && {
            department: input.department.trim(),
          }),
          ...(typeof input.location === 'string' && {
            location: input.location.trim(),
          }),
          ...(input.employmentType !== undefined &&
            input.employmentType !== null && {
              employmentType: input.employmentType,
            }),
          ...(typeof input.workplaceType === 'string' &&
            input.workplaceType.trim().length > 0 && {
              workplaceType: input.workplaceType.trim(),
            }),
          ...(input.salaryRange !== undefined && {
            salaryRange: input.salaryRange
              ? input.salaryRange.trim() || null
              : null,
          }),
          ...(typeof input.summary === 'string' && {
            summary: input.summary.trim(),
          }),
          ...(typeof input.description === 'string' && {
            description: input.description.trim(),
          }),
          ...(Array.isArray(input.requirements) && {
            requirements: input.requirements,
          }),
          ...(Array.isArray(input.benefits) && { benefits: input.benefits }),
          ...(input.applyUrl !== undefined && {
            applyUrl: input.applyUrl ? input.applyUrl.trim() || null : null,
          }),
          ...(input.applyEmail !== undefined && {
            applyEmail: input.applyEmail
              ? input.applyEmail.trim() || null
              : null,
          }),
          ...(input.isActive !== undefined &&
            input.isActive !== null && { isActive: input.isActive }),
          ...(input.featured !== undefined &&
            input.featured !== null && { featured: input.featured }),
          ...(input.publishedAt !== undefined &&
            input.publishedAt !== null && { publishedAt: input.publishedAt }),
          ...(input.closingDate !== undefined && {
            closingDate: input.closingDate,
          }),
        },
      });

      return this.toModel(updated);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          `A job posting with slug "${nextSlug}" already exists`,
        );
      }
      throw error;
    }
  }

  async deleteJobPosting(id: string): Promise<boolean> {
    const existing = await this.prisma.jobPosting.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundException(`Job posting with id "${id}" not found`);
    }

    await this.prisma.jobPosting.delete({ where: { id } });
    return true;
  }
}
