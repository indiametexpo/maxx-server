import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, TeamMember } from '@prisma/client';
import { CloudinaryService } from '../cloudinary/cloudinary.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateTeamMemberInput, UpdateTeamMemberInput } from './team.inputs';
import { PaginatedTeamMembers, TeamMemberModel } from './team.types';

@Injectable()
export class TeamService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cloudinary: CloudinaryService,
  ) {}

  private toModel(member: TeamMember): TeamMemberModel {
    return {
      id: member.id,
      name: member.name,
      role: member.role,
      department: member.department ?? null,
      bio: member.bio,
      highlights: member.highlights ?? [],
      phone: member.phone ?? null,
      email: member.email ?? null,
      linkedinUrl: member.linkedinUrl ?? null,
      instagramUrl: member.instagramUrl ?? null,
      imageUrl: member.imageUrl,
      imagePublicId: member.imagePublicId ?? null,
      displayOrder: member.displayOrder,
      isActive: member.isActive,
      createdAt: member.createdAt,
      updatedAt: member.updatedAt,
    };
  }

  /** Return all active team members sorted by displayOrder for the public /team page. */
  async teamMembers(): Promise<TeamMemberModel[]> {
    const rows = await this.prisma.teamMember.findMany({
      where: { isActive: true },
      orderBy: [{ displayOrder: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map((row) => this.toModel(row));
  }

  async adminTeamMembers(params: {
    page?: number;
    pageSize?: number;
    isActive?: boolean;
    search?: string;
  }): Promise<PaginatedTeamMembers> {
    const page = Math.max(1, params.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 50));

    const where: Prisma.TeamMemberWhereInput = {};

    if (typeof params.isActive === 'boolean') {
      where.isActive = params.isActive;
    }

    if (params.search && params.search.trim().length > 0) {
      const q = params.search.trim();
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { role: { contains: q, mode: 'insensitive' } },
        { department: { contains: q, mode: 'insensitive' } },
        { bio: { contains: q, mode: 'insensitive' } },
      ];
    }

    const [total, items] = await Promise.all([
      this.prisma.teamMember.count({ where }),
      this.prisma.teamMember.findMany({
        where,
        orderBy: [{ displayOrder: 'asc' }, { createdAt: 'desc' }],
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

  async adminTeamMember(id: string): Promise<TeamMemberModel | null> {
    const row = await this.prisma.teamMember.findUnique({ where: { id } });
    return row ? this.toModel(row) : null;
  }

  async createTeamMember(input: CreateTeamMemberInput): Promise<TeamMemberModel> {
    const created = await this.prisma.teamMember.create({
      data: {
        name: input.name.trim(),
        role: input.role.trim(),
        department: input.department?.trim() || null,
        bio: input.bio.trim(),
        highlights: (input.highlights ?? []).map((h) => h.trim()).filter(Boolean),
        phone: input.phone?.trim() || null,
        email: input.email?.trim() || null,
        linkedinUrl: input.linkedinUrl?.trim() || null,
        instagramUrl: input.instagramUrl?.trim() || null,
        imageUrl: input.imageUrl.trim(),
        imagePublicId: input.imagePublicId?.trim() || null,
        displayOrder: input.displayOrder ?? 0,
        isActive: input.isActive ?? true,
      },
    });

    return this.toModel(created);
  }

  async updateTeamMember(
    id: string,
    input: UpdateTeamMemberInput,
  ): Promise<TeamMemberModel> {
    const existing = await this.prisma.teamMember.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Team member with id "${id}" not found`);
    }

    const updated = await this.prisma.teamMember.update({
      where: { id },
      data: {
        ...(typeof input.name === 'string' && { name: input.name.trim() }),
        ...(typeof input.role === 'string' && { role: input.role.trim() }),
        ...(input.department !== undefined && {
          department: input.department ? input.department.trim() || null : null,
        }),
        ...(typeof input.bio === 'string' && { bio: input.bio.trim() }),
        ...(Array.isArray(input.highlights) && {
          highlights: input.highlights.map((h) => h.trim()).filter(Boolean),
        }),
        ...(input.phone !== undefined && {
          phone: input.phone ? input.phone.trim() || null : null,
        }),
        ...(input.email !== undefined && {
          email: input.email ? input.email.trim() || null : null,
        }),
        ...(input.linkedinUrl !== undefined && {
          linkedinUrl: input.linkedinUrl
            ? input.linkedinUrl.trim() || null
            : null,
        }),
        ...(input.instagramUrl !== undefined && {
          instagramUrl: input.instagramUrl
            ? input.instagramUrl.trim() || null
            : null,
        }),
        ...(typeof input.imageUrl === 'string' && {
          imageUrl: input.imageUrl.trim(),
        }),
        ...(input.imagePublicId !== undefined && {
          imagePublicId: input.imagePublicId
            ? input.imagePublicId.trim() || null
            : null,
        }),
        ...(typeof input.displayOrder === 'number' && {
          displayOrder: input.displayOrder,
        }),
        ...(input.isActive !== undefined &&
          input.isActive !== null && { isActive: input.isActive }),
      },
    });

    return this.toModel(updated);
  }

  async deleteTeamMember(id: string): Promise<boolean> {
    const existing = await this.prisma.teamMember.findUnique({
      where: { id },
      select: { id: true, imagePublicId: true },
    });
    if (!existing) {
      throw new NotFoundException(`Team member with id "${id}" not found`);
    }

    await this.prisma.teamMember.delete({ where: { id } });
    if (existing.imagePublicId) {
      await this.cloudinary.deleteImageAsset(existing.imagePublicId);
    }
    return true;
  }
}
