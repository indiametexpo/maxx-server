import {
  Field,
  GraphQLISODateTime,
  ID,
  Int,
  ObjectType,
  registerEnumType,
} from '@nestjs/graphql';
import { EmploymentType } from '@prisma/client';

registerEnumType(EmploymentType, {
  name: 'EmploymentType',
});

@ObjectType('JobPosting')
export class JobPostingModel {
  @Field(() => ID)
  id: string;

  @Field()
  slug: string;

  @Field()
  title: string;

  @Field()
  department: string;

  @Field()
  location: string;

  @Field(() => EmploymentType)
  employmentType: EmploymentType;

  @Field()
  workplaceType: string;

  @Field(() => String, { nullable: true })
  salaryRange?: string | null;

  @Field()
  summary: string;

  @Field()
  description: string;

  @Field(() => [String])
  requirements: string[];

  @Field(() => [String])
  benefits: string[];

  @Field(() => String, { nullable: true })
  applyUrl?: string | null;

  @Field(() => String, { nullable: true })
  applyEmail?: string | null;

  @Field()
  isActive: boolean;

  @Field()
  featured: boolean;

  @Field(() => GraphQLISODateTime)
  publishedAt: Date;

  @Field(() => GraphQLISODateTime, { nullable: true })
  closingDate?: Date | null;

  @Field(() => GraphQLISODateTime)
  createdAt: Date;

  @Field(() => GraphQLISODateTime)
  updatedAt: Date;
}

@ObjectType()
export class PaginatedJobPostings {
  @Field(() => [JobPostingModel])
  items: JobPostingModel[];

  @Field(() => Int)
  total: number;

  @Field(() => Int)
  page: number;

  @Field(() => Int)
  pageSize: number;

  @Field(() => Int)
  totalPages: number;
}
