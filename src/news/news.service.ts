import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { NewsPost, PostStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateNewsPostInput, UpdateNewsPostInput } from './news.inputs';
import {
  NewsAdjacentPost,
  NewsPostModel,
  NewsSummaryPost,
  PaginatedNewsPosts,
} from './news.types';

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

  return normalized || `post-${Date.now()}`;
}

function formatDateEnGb(date: Date): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

@Injectable()
export class NewsService {
  constructor(private readonly prisma: PrismaService) {}

  private toSummary(post: {
    id: string;
    slug: string;
    title: string;
    badge: string;
    dateFormatted: string | null;
    coverImage: string | null;
    publishedAt: Date;
  }): NewsSummaryPost {
    return {
      id: post.id,
      slug: post.slug,
      title: post.title,
      badge: post.badge,
      dateFormatted: post.dateFormatted || formatDateEnGb(post.publishedAt),
      coverImage: post.coverImage ?? null,
      publishedAt: post.publishedAt,
    };
  }

  private toModel(
    post: NewsPost,
    extras?: {
      prevPost?: NewsAdjacentPost | null;
      nextPost?: NewsAdjacentPost | null;
      relatedPosts?: NewsSummaryPost[];
    },
  ): NewsPostModel {
    return {
      id: post.id,
      slug: post.slug,
      title: post.title,
      metaTitle: post.metaTitle ?? null,
      metaDescription: post.metaDescription ?? null,
      badge: post.badge,
      category: post.category,
      tags: post.tags ?? [],
      author: post.author ?? null,
      coverImage: post.coverImage ?? null,
      excerpt: post.excerpt ?? null,
      body: post.body,
      publishedAt: post.publishedAt,
      dateFormatted: post.dateFormatted || formatDateEnGb(post.publishedAt),
      status: post.status,
      featured: post.featured,
      relatedSlugs: post.relatedSlugs ?? [],
      createdAt: post.createdAt,
      updatedAt: post.updatedAt,
      prevPost: extras?.prevPost ?? null,
      nextPost: extras?.nextPost ?? null,
      relatedPosts: extras?.relatedPosts ?? [],
    };
  }

  async newsPosts(params: {
    page?: number;
    pageSize?: number;
    badge?: string;
    category?: string;
    search?: string;
    excludeSlug?: string;
  }): Promise<PaginatedNewsPosts> {
    const page = Math.max(1, params.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 6));

    const where: Prisma.NewsPostWhereInput = {
      status: PostStatus.PUBLISHED,
    };

    if (params.badge && params.badge.trim().length > 0) {
      where.badge = {
        equals: params.badge.trim(),
        mode: 'insensitive',
      };
    }

    if (params.category && params.category.trim().length > 0) {
      where.category = {
        equals: params.category.trim(),
        mode: 'insensitive',
      };
    }

    if (params.excludeSlug && params.excludeSlug.trim().length > 0) {
      const raw = params.excludeSlug.trim();
      const decoded = safeDecodeSlug(raw);
      where.slug = {
        notIn: Array.from(new Set([raw, decoded])),
      };
    }

    if (params.search && params.search.trim().length > 0) {
      const q = params.search.trim();
      where.OR = [
        { title: { contains: q, mode: 'insensitive' } },
        { excerpt: { contains: q, mode: 'insensitive' } },
        { badge: { contains: q, mode: 'insensitive' } },
        { category: { contains: q, mode: 'insensitive' } },
      ];
    }

    const [total, posts] = await Promise.all([
      this.prisma.newsPost.count({ where }),
      this.prisma.newsPost.findMany({
        where,
        orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    const totalPages = Math.ceil(total / pageSize);

    return {
      items: posts.map((post) => this.toModel(post)),
      total,
      page,
      pageSize,
      totalPages,
      hasNextPage: page * pageSize < total,
      hasPrevPage: page > 1,
    };
  }

  async featuredNewsPost(): Promise<NewsPostModel | null> {
    let post = await this.prisma.newsPost.findFirst({
      where: {
        status: PostStatus.PUBLISHED,
        featured: true,
      },
      orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
    });

    if (!post) {
      post = await this.prisma.newsPost.findFirst({
        where: {
          status: PostStatus.PUBLISHED,
        },
        orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
      });
    }

    return post ? this.toModel(post) : null;
  }

  async newsPost(slug: string): Promise<NewsPostModel | null> {
    const trimmed = slug.trim();
    const decoded = safeDecodeSlug(trimmed);
    const candidates = Array.from(new Set([trimmed, decoded]));

    const post = await this.prisma.newsPost.findFirst({
      where: {
        status: PostStatus.PUBLISHED,
        slug: { in: candidates },
      },
    });

    if (!post) {
      return null;
    }

    const [prevPost, nextPost, relatedPosts] = await Promise.all([
      this.prisma.newsPost.findFirst({
        where: {
          status: PostStatus.PUBLISHED,
          OR: [
            { publishedAt: { gt: post.publishedAt } },
            {
              publishedAt: post.publishedAt,
              id: { gt: post.id },
            },
          ],
        },
        orderBy: [{ publishedAt: 'asc' }, { id: 'asc' }],
        select: { slug: true, title: true },
      }),
      this.prisma.newsPost.findFirst({
        where: {
          status: PostStatus.PUBLISHED,
          OR: [
            { publishedAt: { lt: post.publishedAt } },
            {
              publishedAt: post.publishedAt,
              id: { lt: post.id },
            },
          ],
        },
        orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
        select: { slug: true, title: true },
      }),
      this.resolveRelatedPosts(post),
    ]);

    return this.toModel(post, {
      prevPost: prevPost ?? null,
      nextPost: nextPost ?? null,
      relatedPosts,
    });
  }

  private async resolveRelatedPosts(post: NewsPost): Promise<NewsSummaryPost[]> {
    const collected: NewsSummaryPost[] = [];
    const seenIds = new Set<string>([post.id]);

    const summarySelect = {
      id: true,
      slug: true,
      title: true,
      badge: true,
      dateFormatted: true,
      coverImage: true,
      publishedAt: true,
    } as const;

    if (post.relatedSlugs && post.relatedSlugs.length > 0) {
      const normalizedSlugs = post.relatedSlugs
        .map((s) => safeDecodeSlug(s.trim()))
        .filter((s) => s.length > 0);
      const slugCandidates = Array.from(
        new Set([...post.relatedSlugs, ...normalizedSlugs]),
      );

      if (slugCandidates.length > 0) {
        const matched = await this.prisma.newsPost.findMany({
          where: {
            status: PostStatus.PUBLISHED,
            id: { not: post.id },
            slug: { in: slugCandidates },
          },
          select: summarySelect,
        });

        const bySlug = new Map(matched.map((item) => [item.slug, item]));
        for (const rawSlug of post.relatedSlugs) {
          const item =
            bySlug.get(rawSlug) ?? bySlug.get(safeDecodeSlug(rawSlug.trim()));
          if (item && !seenIds.has(item.id)) {
            seenIds.add(item.id);
            collected.push(this.toSummary(item));
            if (collected.length >= 3) {
              return collected;
            }
          }
        }
      }
    }

    if (collected.length < 3) {
      const sameBadge = await this.prisma.newsPost.findMany({
        where: {
          status: PostStatus.PUBLISHED,
          id: { notIn: Array.from(seenIds) },
          badge: post.badge,
        },
        orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
        take: 3 - collected.length,
        select: summarySelect,
      });

      for (const item of sameBadge) {
        if (!seenIds.has(item.id)) {
          seenIds.add(item.id);
          collected.push(this.toSummary(item));
        }
      }
    }

    if (collected.length < 3) {
      const fallback = await this.prisma.newsPost.findMany({
        where: {
          status: PostStatus.PUBLISHED,
          id: { notIn: Array.from(seenIds) },
        },
        orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
        take: 3 - collected.length,
        select: summarySelect,
      });

      for (const item of fallback) {
        if (!seenIds.has(item.id)) {
          seenIds.add(item.id);
          collected.push(this.toSummary(item));
        }
      }
    }

    return collected;
  }

  async newsCategories(): Promise<string[]> {
    const rows = await this.prisma.newsPost.findMany({
      where: { status: PostStatus.PUBLISHED },
      distinct: ['badge'],
      select: { badge: true },
      orderBy: { badge: 'asc' },
    });

    return rows.map((row) => row.badge);
  }

  async adminNewsPosts(params: {
    page?: number;
    pageSize?: number;
    status?: PostStatus;
    search?: string;
  }): Promise<PaginatedNewsPosts> {
    const page = Math.max(1, params.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 20));

    const where: Prisma.NewsPostWhereInput = {};

    if (params.status) {
      where.status = params.status;
    }

    if (params.search && params.search.trim().length > 0) {
      const q = params.search.trim();
      where.OR = [
        { title: { contains: q, mode: 'insensitive' } },
        { slug: { contains: q, mode: 'insensitive' } },
        { excerpt: { contains: q, mode: 'insensitive' } },
        { badge: { contains: q, mode: 'insensitive' } },
      ];
    }

    const [total, posts] = await Promise.all([
      this.prisma.newsPost.count({ where }),
      this.prisma.newsPost.findMany({
        where,
        orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    const totalPages = Math.ceil(total / pageSize);

    return {
      items: posts.map((post) => this.toModel(post)),
      total,
      page,
      pageSize,
      totalPages,
      hasNextPage: page * pageSize < total,
      hasPrevPage: page > 1,
    };
  }

  async adminNewsPost(id: string): Promise<NewsPostModel | null> {
    const post = await this.prisma.newsPost.findUnique({
      where: { id },
    });

    return post ? this.toModel(post) : null;
  }

  async createNewsPost(input: CreateNewsPostInput): Promise<NewsPostModel> {
    const slug = input.slug ? input.slug.trim() : slugify(input.title);

    const existing = await this.prisma.newsPost.findUnique({
      where: { slug },
      select: { id: true },
    });

    if (existing) {
      throw new ConflictException(
        `A news post with slug "${slug}" already exists`,
      );
    }

    const publishedAt = input.publishedAt ?? new Date();
    const badge = input.badge?.trim() || 'NEWS';
    const category = input.category?.trim() || badge;
    const dateFormatted =
      input.dateFormatted?.trim() || formatDateEnGb(publishedAt);

    try {
      const created = await this.prisma.newsPost.create({
        data: {
          slug,
          title: input.title.trim(),
          metaTitle: input.metaTitle?.trim() || null,
          metaDescription: input.metaDescription?.trim() || null,
          badge,
          category,
          tags: input.tags ?? [],
          author: input.author?.trim() || 'Rapiergroup',
          coverImage: input.coverImage?.trim() || null,
          excerpt: input.excerpt?.trim() || null,
          body: input.body as Prisma.InputJsonValue,
          publishedAt,
          dateFormatted,
          status: input.status ?? PostStatus.DRAFT,
          featured: input.featured ?? false,
          relatedSlugs: input.relatedSlugs ?? [],
        },
      });

      return this.toModel(created);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          `A news post with slug "${slug}" already exists`,
        );
      }
      throw error;
    }
  }

  async updateNewsPost(
    id: string,
    input: UpdateNewsPostInput,
  ): Promise<NewsPostModel> {
    const existing = await this.prisma.newsPost.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException(`News post with id "${id}" not found`);
    }

    const nextSlug =
      typeof input.slug === 'string' && input.slug.trim().length > 0
        ? input.slug.trim()
        : existing.slug;

    if (nextSlug !== existing.slug) {
      const duplicate = await this.prisma.newsPost.findUnique({
        where: { slug: nextSlug },
        select: { id: true },
      });
      if (duplicate && duplicate.id !== id) {
        throw new ConflictException(
          `A news post with slug "${nextSlug}" already exists`,
        );
      }
    }

    const nextPublishedAt = input.publishedAt ?? existing.publishedAt;
    const nextDateFormatted =
      input.dateFormatted !== undefined && input.dateFormatted !== null
        ? input.dateFormatted.trim() || formatDateEnGb(nextPublishedAt)
        : input.publishedAt !== undefined && input.publishedAt !== null
          ? formatDateEnGb(nextPublishedAt)
          : existing.dateFormatted;

    try {
      const updated = await this.prisma.newsPost.update({
        where: { id },
        data: {
          ...(typeof input.title === 'string' && {
            title: input.title.trim(),
          }),
          ...(nextSlug !== existing.slug && { slug: nextSlug }),
          ...(input.metaTitle !== undefined && {
            metaTitle: input.metaTitle ? input.metaTitle.trim() || null : null,
          }),
          ...(input.metaDescription !== undefined && {
            metaDescription: input.metaDescription
              ? input.metaDescription.trim() || null
              : null,
          }),
          ...(typeof input.badge === 'string' &&
            input.badge.trim().length > 0 && {
              badge: input.badge.trim(),
            }),
          ...(typeof input.category === 'string' &&
            input.category.trim().length > 0 && {
              category: input.category.trim(),
            }),
          ...(Array.isArray(input.tags) && { tags: input.tags }),
          ...(input.author !== undefined && {
            author: input.author ? input.author.trim() || null : null,
          }),
          ...(input.coverImage !== undefined && {
            coverImage: input.coverImage
              ? input.coverImage.trim() || null
              : null,
          }),
          ...(input.excerpt !== undefined && {
            excerpt: input.excerpt ? input.excerpt.trim() || null : null,
          }),
          ...(input.body !== undefined &&
            input.body !== null && {
              body: input.body as Prisma.InputJsonValue,
            }),
          ...(input.publishedAt !== undefined &&
            input.publishedAt !== null && {
              publishedAt: nextPublishedAt,
            }),
          ...(nextDateFormatted !== existing.dateFormatted && {
            dateFormatted: nextDateFormatted,
          }),
          ...(input.status !== undefined &&
            input.status !== null && { status: input.status }),
          ...(input.featured !== undefined &&
            input.featured !== null && { featured: input.featured }),
          ...(Array.isArray(input.relatedSlugs) && {
            relatedSlugs: input.relatedSlugs,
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
          `A news post with slug "${nextSlug}" already exists`,
        );
      }
      throw error;
    }
  }

  async deleteNewsPost(id: string): Promise<boolean> {
    const existing = await this.prisma.newsPost.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundException(`News post with id "${id}" not found`);
    }

    await this.prisma.newsPost.delete({ where: { id } });
    return true;
  }
}
