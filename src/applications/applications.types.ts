import {
  Field,
  GraphQLISODateTime,
  ID,
  Int,
  ObjectType,
  registerEnumType,
} from '@nestjs/graphql';
import { ApplicationStatus } from '@prisma/client';

registerEnumType(ApplicationStatus, {
  name: 'ApplicationStatus',
});

@ObjectType('ApplicationJobSummary')
export class ApplicationJobSummaryModel {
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
}

@ObjectType('JobApplication')
export class JobApplicationModel {
  @Field(() => ID)
  id: string;

  @Field()
  jobId: string;

  @Field(() => ApplicationJobSummaryModel, { nullable: true })
  job?: ApplicationJobSummaryModel | null;

  @Field()
  fullName: string;

  @Field()
  email: string;

  @Field()
  phone: string;

  @Field(() => String, { nullable: true })
  location?: string | null;

  @Field(() => String, { nullable: true })
  currentRole?: string | null;

  @Field(() => String, { nullable: true })
  yearsExperience?: string | null;

  @Field(() => String, { nullable: true })
  noticePeriod?: string | null;

  @Field(() => String, { nullable: true })
  linkedinUrl?: string | null;

  @Field(() => String, { nullable: true })
  portfolioUrl?: string | null;

  @Field(() => String, { nullable: true })
  coverLetter?: string | null;

  @Field()
  resumeUrl: string;

  @Field(() => String, { nullable: true })
  resumePublicId?: string | null;

  @Field()
  resumeFileName: string;

  @Field(() => String, { nullable: true })
  resumeMimeType?: string | null;

  @Field(() => Int, { nullable: true })
  resumeSize?: number | null;

  @Field(() => ApplicationStatus)
  status: ApplicationStatus;

  @Field(() => String, { nullable: true })
  notes?: string | null;

  @Field(() => GraphQLISODateTime)
  createdAt: Date;

  @Field(() => GraphQLISODateTime)
  updatedAt: Date;
}

@ObjectType()
export class PaginatedJobApplications {
  @Field(() => [JobApplicationModel])
  items: JobApplicationModel[];

  @Field(() => Int)
  total: number;

  @Field(() => Int)
  page: number;

  @Field(() => Int)
  pageSize: number;

  @Field(() => Int)
  totalPages: number;
}
