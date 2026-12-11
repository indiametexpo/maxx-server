import { Injectable, NotFoundException } from '@nestjs/common';
import { ContactStatus, ContactSubmission, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateContactSubmissionInput,
  UpdateContactSubmissionInput,
} from './contact.inputs';
import {
  ContactSubmissionModel,
  PaginatedContactSubmissions,
} from './contact.types';

@Injectable()
export class ContactService {
  constructor(private readonly prisma: PrismaService) {}

  private toModel(row: ContactSubmission): ContactSubmissionModel {
    return {
      id: row.id,
      name: row.name,
      email: row.email,
      phone: row.phone ?? null,
      company: row.company ?? null,
      subject: row.subject ?? null,
      message: row.message,
      source: row.source,
      status: row.status,
      notes: row.notes ?? null,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  /** Persist a public Contact Us enquiry submission. */
  async submitContactForm(
    input: CreateContactSubmissionInput,
  ): Promise<ContactSubmissionModel> {
    const created = await this.prisma.contactSubmission.create({
      data: {
        name: input.name.trim(),
        email: input.email.trim().toLowerCase(),
        phone: input.phone?.trim() || null,
        company: input.company?.trim() || null,
        subject: input.subject?.trim() || null,
        message: input.message.trim(),
        source: input.source?.trim() || 'footer',
        status: ContactStatus.NEW,
      },
    });

    return this.toModel(created);
  }

  async adminContactSubmissions(params: {
    page?: number;
    pageSize?: number;
    status?: ContactStatus;
    search?: string;
  }): Promise<PaginatedContactSubmissions> {
    const page = Math.max(1, params.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 25));

    const where: Prisma.ContactSubmissionWhereInput = {};

    if (params.status) {
      where.status = params.status;
    }

    if (params.search && params.search.trim().length > 0) {
      const q = params.search.trim();
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
        { company: { contains: q, mode: 'insensitive' } },
        { subject: { contains: q, mode: 'insensitive' } },
        { message: { contains: q, mode: 'insensitive' } },
      ];
    }

    const [total, items] = await Promise.all([
      this.prisma.contactSubmission.count({ where }),
      this.prisma.contactSubmission.findMany({
        where,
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

  async adminContactSubmission(
    id: string,
  ): Promise<ContactSubmissionModel | null> {
    const row = await this.prisma.contactSubmission.findUnique({
      where: { id },
    });
    return row ? this.toModel(row) : null;
  }

  async updateContactSubmission(
    id: string,
    input: UpdateContactSubmissionInput,
  ): Promise<ContactSubmissionModel> {
    const existing = await this.prisma.contactSubmission.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundException(
        `Contact submission with id "${id}" not found`,
      );
    }

    const updated = await this.prisma.contactSubmission.update({
      where: { id },
      data: {
        ...(input.status !== undefined &&
          input.status !== null && { status: input.status }),
        ...(input.notes !== undefined && {
          notes: input.notes ? input.notes.trim() || null : null,
        }),
      },
    });

    return this.toModel(updated);
  }

  async deleteContactSubmission(id: string): Promise<boolean> {
    const existing = await this.prisma.contactSubmission.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundException(
        `Contact submission with id "${id}" not found`,
      );
    }

    await this.prisma.contactSubmission.delete({ where: { id } });
    return true;
  }
}
