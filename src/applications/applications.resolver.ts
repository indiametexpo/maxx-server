import { UseGuards } from '@nestjs/common';
import { Args, ID, Int, Mutation, Query, Resolver } from '@nestjs/graphql';
import { ApplicationStatus } from '@prisma/client';
import { GqlAuthGuard } from '../auth/gql-auth.guard';
import {
  CreateJobApplicationInput,
  UpdateJobApplicationInput,
} from './applications.inputs';
import { ApplicationsService } from './applications.service';
import {
  JobApplicationModel,
  PaginatedJobApplications,
} from './applications.types';

@Resolver(() => JobApplicationModel)
export class ApplicationsResolver {
  constructor(private readonly applicationsService: ApplicationsService) {}

  @Mutation(() => JobApplicationModel)
  async submitJobApplication(
    @Args('input') input: CreateJobApplicationInput,
  ): Promise<JobApplicationModel> {
    return this.applicationsService.submitJobApplication(input);
  }

  @Query(() => PaginatedJobApplications)
  @UseGuards(GqlAuthGuard)
  async adminJobApplications(
    @Args('page', { type: () => Int, nullable: true, defaultValue: 1 })
    page?: number,
    @Args('pageSize', { type: () => Int, nullable: true, defaultValue: 25 })
    pageSize?: number,
    @Args('jobId', { nullable: true }) jobId?: string,
    @Args('status', { type: () => ApplicationStatus, nullable: true })
    status?: ApplicationStatus,
    @Args('search', { nullable: true }) search?: string,
  ): Promise<PaginatedJobApplications> {
    return this.applicationsService.adminJobApplications({
      page,
      pageSize,
      jobId,
      status,
      search,
    });
  }

  @Query(() => JobApplicationModel, { nullable: true })
  @UseGuards(GqlAuthGuard)
  async adminJobApplication(
    @Args('id', { type: () => ID }) id: string,
  ): Promise<JobApplicationModel | null> {
    return this.applicationsService.adminJobApplication(id);
  }

  @Mutation(() => JobApplicationModel)
  @UseGuards(GqlAuthGuard)
  async updateJobApplication(
    @Args('id', { type: () => ID }) id: string,
    @Args('input') input: UpdateJobApplicationInput,
  ): Promise<JobApplicationModel> {
    return this.applicationsService.updateJobApplication(id, input);
  }

  @Mutation(() => Boolean)
  @UseGuards(GqlAuthGuard)
  async deleteJobApplication(
    @Args('id', { type: () => ID }) id: string,
  ): Promise<boolean> {
    return this.applicationsService.deleteJobApplication(id);
  }
}
