import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ApplicationStatus, JobApplication, Prisma } from '@prisma/client';
import { CloudinaryService } from '../cloudinary/cloudinary.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateJobApplicationInput,
  UpdateJobApplicationInput,
} from './applications.inputs';
import {
  JobApplicationModel,
  PaginatedJobApplications,
} from './applications.types';

type JobApplicationWithJob = JobApplication & {
  job?: {
    id: string;
    slug: string;
    title: string;
    department: string;
    location: string;
  } | null;
};

@Injectable()
export class ApplicationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cloudinary: CloudinaryService,
  ) {}

  private toModel(row: JobApplicationWithJob): JobApplicationModel {
    return {
      id: row.id,
      jobId: row.jobId,
      job: row.job ?? null,
      fullName: row.fullName,
      email: row.email,
      phone: row.phone,
      location: row.location ?? null,
      currentRole: row.currentRole ?? null,
      yearsExperience: row.yearsExperience ?? null,
      noticePeriod: row.noticePeriod ?? null,
      linkedinUrl: row.linkedinUrl ?? null,
      portfolioUrl: row.portfolioUrl ?? null,
      coverLetter: row.coverLetter ?? null,
      resumeUrl: row.resumeUrl,
      resumePublicId: row.resumePublicId ?? null,
      resumeFileName: row.resumeFileName,
      resumeMimeType: row.resumeMimeType ?? null,
      resumeSize: row.resumeSize ?? null,
      status: row.status,
      notes: row.notes ?? null,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  /** Persist a job application submitted by a candidate for an active role. */
  async submitJobApplication(
    input: CreateJobApplicationInput,
  ): Promise<JobApplicationModel> {
    const job = await this.prisma.jobPosting.findUnique({
      where: { id: input.jobId },
      select: { id: true, isActive: true },
    });

    if (!job || !job.isActive) {
      throw new BadRequestException(
        'This job posting is no longer accepting applications.',
      );
    }

    const created = await this.prisma.jobApplication.create({
      data: {
        jobId: job.id,
        fullName: input.fullName.trim(),
        email: input.email.trim().toLowerCase(),
        phone: input.phone.trim(),
        location: input.location?.trim() || null,
        currentRole: input.currentRole?.trim() || null,
        yearsExperience: input.yearsExperience?.trim() || null,
        noticePeriod: input.noticePeriod?.trim() || null,
        linkedinUrl: input.linkedinUrl?.trim() || null,
        portfolioUrl: input.portfolioUrl?.trim() || null,
        coverLetter: input.coverLetter?.trim() || null,
        resumeUrl: input.resumeUrl.trim(),
        resumePublicId: input.resumePublicId?.trim() || null,
        resumeFileName: input.resumeFileName.trim(),
        resumeMimeType: input.resumeMimeType?.trim() || null,
        resumeSize: input.resumeSize ?? null,
        status: ApplicationStatus.NEW,
      },
      include: {
        job: {
          select: {
            id: true,
            slug: true,
            title: true,
            department: true,
            location: true,
          },
        },
      },
    });

    return this.toModel(created);
  }

  async adminJobApplications(params: {
    page?: number;
    pageSize?: number;
    jobId?: string;
    status?: ApplicationStatus;
    search?: string;
  }): Promise<PaginatedJobApplications> {
    const page = Math.max(1, params.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 25));

    const where: Prisma.JobApplicationWhereInput = {};

    if (params.jobId && params.jobId.trim().length > 0) {
      where.jobId = params.jobId.trim();
    }

    if (params.status) {
      where.status = params.status;
    }

    if (params.search && params.search.trim().length > 0) {
      const q = params.search.trim();
      where.OR = [
        { fullName: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
        { currentRole: { contains: q, mode: 'insensitive' } },
        { location: { contains: q, mode: 'insensitive' } },
        { job: { title: { contains: q, mode: 'insensitive' } } },
      ];
    }

    const [total, items] = await Promise.all([
      this.prisma.jobApplication.count({ where }),
      this.prisma.jobApplication.findMany({
        where,
        include: {
          job: {
            select: {
              id: true,
              slug: true,
              title: true,
              department: true,
              location: true,
            },
          },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      items: items.map((row) => this.toModel(row)),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async adminJobApplication(id: string): Promise<JobApplicationModel | null> {
    const row = await this.prisma.jobApplication.findUnique({
      where: { id },
      include: {
        job: {
          select: {
            id: true,
            slug: true,
            title: true,
            department: true,
            location: true,
          },
        },
      },
    });
    return row ? this.toModel(row) : null;
  }

  async updateJobApplication(
    id: string,
    input: UpdateJobApplicationInput,
  ): Promise<JobApplicationModel> {
    const existing = await this.prisma.jobApplication.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundException(`Job application with id "${id}" not found`);
    }

    const updated = await this.prisma.jobApplication.update({
      where: { id },
      data: {
        ...(input.status !== undefined &&
          input.status !== null && { status: input.status }),
        ...(input.notes !== undefined && {
          notes: input.notes ? input.notes.trim() || null : null,
        }),
      },
      include: {
        job: {
          select: {
            id: true,
            slug: true,
            title: true,
            department: true,
            location: true,
          },
        },
      },
    });

    return this.toModel(updated);
  }

  async deleteJobApplication(id: string): Promise<boolean> {
    const existing = await this.prisma.jobApplication.findUnique({
      where: { id },
      select: { id: true, resumePublicId: true },
    });

    if (!existing) {
      throw new NotFoundException(`Job application with id "${id}" not found`);
    }

    await this.prisma.jobApplication.delete({ where: { id } });

    if (existing.resumePublicId) {
      await this.cloudinary.deleteRawAsset(existing.resumePublicId);
    }

    return true;
  }
}
