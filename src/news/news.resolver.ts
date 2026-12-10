import { UseGuards } from '@nestjs/common';
import {
  Args,
  ID,
  Int,
  Mutation,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from '@nestjs/graphql';
import { PostStatus } from '@prisma/client';
import { GqlAuthGuard } from '../auth/gql-auth.guard';
import { CreateNewsPostInput, UpdateNewsPostInput } from './news.inputs';
import { NewsService } from './news.service';
import {
  NewsPostModel,
  NewsSummaryPost,
  PaginatedNewsPosts,
} from './news.types';

@Resolver(() => NewsPostModel)
export class NewsResolver {
  constructor(private readonly newsService: NewsService) {}

  @ResolveField(() => [NewsSummaryPost])
  relatedPosts(@Parent() post: NewsPostModel): NewsSummaryPost[] {
    return post.relatedPosts ?? [];
  }

  @Query(() => PaginatedNewsPosts)
  async newsPosts(
    @Args('page', { type: () => Int, nullable: true, defaultValue: 1 })
    page?: number,
    @Args('pageSize', { type: () => Int, nullable: true, defaultValue: 6 })
    pageSize?: number,
    @Args('badge', { nullable: true }) badge?: string,
    @Args('category', { nullable: true }) category?: string,
    @Args('search', { nullable: true }) search?: string,
    @Args('excludeSlug', { nullable: true }) excludeSlug?: string,
  ): Promise<PaginatedNewsPosts> {
    return this.newsService.newsPosts({
      page,
      pageSize,
      badge,
      category,
      search,
      excludeSlug,
    });
  }

  @Query(() => NewsPostModel, { nullable: true })
  async featuredNewsPost(): Promise<NewsPostModel | null> {
    return this.newsService.featuredNewsPost();
  }

  @Query(() => NewsPostModel, { nullable: true })
  async newsPost(@Args('slug') slug: string): Promise<NewsPostModel | null> {
    return this.newsService.newsPost(slug);
  }

  @Query(() => [String])
  async newsCategories(): Promise<string[]> {
    return this.newsService.newsCategories();
  }

  @Query(() => PaginatedNewsPosts)
  @UseGuards(GqlAuthGuard)
  async adminNewsPosts(
    @Args('page', { type: () => Int, nullable: true, defaultValue: 1 })
    page?: number,
    @Args('pageSize', { type: () => Int, nullable: true, defaultValue: 20 })
    pageSize?: number,
    @Args('status', { type: () => PostStatus, nullable: true })
    status?: PostStatus,
    @Args('search', { nullable: true }) search?: string,
  ): Promise<PaginatedNewsPosts> {
    return this.newsService.adminNewsPosts({
      page,
      pageSize,
      status,
      search,
    });
  }

  @Query(() => NewsPostModel, { nullable: true })
  @UseGuards(GqlAuthGuard)
  async adminNewsPost(
    @Args('id', { type: () => ID }) id: string,
  ): Promise<NewsPostModel | null> {
    return this.newsService.adminNewsPost(id);
  }

  @Mutation(() => NewsPostModel)
  @UseGuards(GqlAuthGuard)
  async createNewsPost(
    @Args('input') input: CreateNewsPostInput,
  ): Promise<NewsPostModel> {
    return this.newsService.createNewsPost(input);
  }

  @Mutation(() => NewsPostModel)
  @UseGuards(GqlAuthGuard)
  async updateNewsPost(
    @Args('id', { type: () => ID }) id: string,
    @Args('input') input: UpdateNewsPostInput,
  ): Promise<NewsPostModel> {
    return this.newsService.updateNewsPost(id, input);
  }

  @Mutation(() => Boolean)
  @UseGuards(GqlAuthGuard)
  async deleteNewsPost(
    @Args('id', { type: () => ID }) id: string,
  ): Promise<boolean> {
    return this.newsService.deleteNewsPost(id);
  }
}
