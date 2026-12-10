import {
  Field,
  GraphQLISODateTime,
  ID,
  Int,
  ObjectType,
  registerEnumType,
} from '@nestjs/graphql';
import { PostStatus } from '@prisma/client';
import GraphQLJSON from 'graphql-type-json';

registerEnumType(PostStatus, {
  name: 'PostStatus',
});

@ObjectType()
export class NewsAdjacentPost {
  @Field()
  slug: string;

  @Field()
  title: string;
}

@ObjectType()
export class NewsSummaryPost {
  @Field(() => ID)
  id: string;

  @Field()
  slug: string;

  @Field()
  title: string;

  @Field()
  badge: string;

  @Field()
  dateFormatted: string;

  @Field(() => String, { nullable: true })
  coverImage?: string | null;

  @Field(() => GraphQLISODateTime)
  publishedAt: Date;
}

@ObjectType('NewsPost')
export class NewsPostModel {
  @Field(() => ID)
  id: string;

  @Field()
  slug: string;

  @Field()
  title: string;

  @Field(() => String, { nullable: true })
  metaTitle?: string | null;

  @Field(() => String, { nullable: true })
  metaDescription?: string | null;

  @Field()
  badge: string;

  @Field()
  category: string;

  @Field(() => [String])
  tags: string[];

  @Field(() => String, { nullable: true })
  author?: string | null;

  @Field(() => String, { nullable: true })
  coverImage?: string | null;

  @Field(() => String, { nullable: true })
  excerpt?: string | null;

  @Field(() => GraphQLJSON)
  body: unknown;

  @Field(() => GraphQLISODateTime)
  publishedAt: Date;

  @Field()
  dateFormatted: string;

  @Field(() => PostStatus)
  status: PostStatus;

  @Field()
  featured: boolean;

  @Field(() => [String])
  relatedSlugs: string[];

  @Field(() => GraphQLISODateTime)
  createdAt: Date;

  @Field(() => GraphQLISODateTime)
  updatedAt: Date;

  @Field(() => NewsAdjacentPost, { nullable: true })
  prevPost?: NewsAdjacentPost | null;

  @Field(() => NewsAdjacentPost, { nullable: true })
  nextPost?: NewsAdjacentPost | null;

  @Field(() => [NewsSummaryPost])
  relatedPosts: NewsSummaryPost[];
}

@ObjectType()
export class PaginatedNewsPosts {
  @Field(() => [NewsPostModel])
  items: NewsPostModel[];

  @Field(() => Int)
  total: number;

  @Field(() => Int)
  page: number;

  @Field(() => Int)
  pageSize: number;

  @Field(() => Int)
  totalPages: number;

  @Field()
  hasNextPage: boolean;

  @Field()
  hasPrevPage: boolean;
}
