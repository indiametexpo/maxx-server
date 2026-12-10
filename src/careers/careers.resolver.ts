import { UseGuards } from '@nestjs/common';
import { Args, ID, Int, Mutation, Query, Resolver } from '@nestjs/graphql';
import { EmploymentType } from '@prisma/client';
import { GqlAuthGuard } from '../auth/gql-auth.guard';
import {
  CreateJobPostingInput,
  UpdateJobPostingInput,
} from './careers.inputs';
import { CareersService } from './careers.service';
import { JobPostingModel, PaginatedJobPostings } from './careers.types';

@Resolver(() => JobPostingModel)
export class CareersResolver {
  constructor(private readonly careersService: CareersService) {}

  @Query(() => PaginatedJobPostings)
  async jobPostings(
    @Args('employmentType', { type: () => EmploymentType, nullable: true })
    employmentType?: EmploymentType,
    @Args('department', { nullable: true }) department?: string,
    @Args('search', { nullable: true }) search?: string,
    @Args('page', { type: () => Int, nullable: true, defaultValue: 1 })
    page?: number,
    @Args('pageSize', { type: () => Int, nullable: true, defaultValue: 50 })
    pageSize?: number,
  ): Promise<PaginatedJobPostings> {
    return this.careersService.jobPostings({
      employmentType,
      department,
      search,
      page,
      pageSize,
    });
  }

  @Query(() => JobPostingModel, { nullable: true })
  async jobPosting(@Args('slug') slug: string): Promise<JobPostingModel | null> {
    return this.careersService.jobPosting(slug);
  }

  @Query(() => [String])
  async jobDepartments(): Promise<string[]> {
    return this.careersService.jobDepartments();
  }

  @Query(() => PaginatedJobPostings)
  @UseGuards(GqlAuthGuard)
  async adminJobPostings(
    @Args('page', { type: () => Int, nullable: true, defaultValue: 1 })
    page?: number,
    @Args('pageSize', { type: () => Int, nullable: true, defaultValue: 50 })
    pageSize?: number,
    @Args('isActive', { nullable: true }) isActive?: boolean,
    @Args('search', { nullable: true }) search?: string,
  ): Promise<PaginatedJobPostings> {
    return this.careersService.adminJobPostings({
      page,
      pageSize,
      isActive,
      search,
    });
  }

  @Query(() => JobPostingModel, { nullable: true })
  @UseGuards(GqlAuthGuard)
  async adminJobPosting(
    @Args('id', { type: () => ID }) id: string,
  ): Promise<JobPostingModel | null> {
    return this.careersService.adminJobPosting(id);
  }

  @Mutation(() => JobPostingModel)
  @UseGuards(GqlAuthGuard)
  async createJobPosting(
    @Args('input') input: CreateJobPostingInput,
  ): Promise<JobPostingModel> {
    return this.careersService.createJobPosting(input);
  }

  @Mutation(() => JobPostingModel)
  @UseGuards(GqlAuthGuard)
  async updateJobPosting(
    @Args('id', { type: () => ID }) id: string,
    @Args('input') input: UpdateJobPostingInput,
  ): Promise<JobPostingModel> {
    return this.careersService.updateJobPosting(id, input);
  }

  @Mutation(() => Boolean)
  @UseGuards(GqlAuthGuard)
  async deleteJobPosting(
    @Args('id', { type: () => ID }) id: string,
  ): Promise<boolean> {
    return this.careersService.deleteJobPosting(id);
  }
}
