import { UseGuards } from '@nestjs/common';
import { Args, ID, Int, Mutation, Query, Resolver } from '@nestjs/graphql';
import { GqlAuthGuard } from '../auth/gql-auth.guard';
import { CreateTeamMemberInput, UpdateTeamMemberInput } from './team.inputs';
import { TeamService } from './team.service';
import { PaginatedTeamMembers, TeamMemberModel } from './team.types';

@Resolver(() => TeamMemberModel)
export class TeamResolver {
  constructor(private readonly teamService: TeamService) {}

  @Query(() => [TeamMemberModel])
  async teamMembers(): Promise<TeamMemberModel[]> {
    return this.teamService.teamMembers();
  }

  @Query(() => PaginatedTeamMembers)
  @UseGuards(GqlAuthGuard)
  async adminTeamMembers(
    @Args('page', { type: () => Int, nullable: true, defaultValue: 1 })
    page?: number,
    @Args('pageSize', { type: () => Int, nullable: true, defaultValue: 50 })
    pageSize?: number,
    @Args('isActive', { nullable: true }) isActive?: boolean,
    @Args('search', { nullable: true }) search?: string,
  ): Promise<PaginatedTeamMembers> {
    return this.teamService.adminTeamMembers({
      page,
      pageSize,
      isActive,
      search,
    });
  }

  @Query(() => TeamMemberModel, { nullable: true })
  @UseGuards(GqlAuthGuard)
  async adminTeamMember(
    @Args('id', { type: () => ID }) id: string,
  ): Promise<TeamMemberModel | null> {
    return this.teamService.adminTeamMember(id);
  }

  @Mutation(() => TeamMemberModel)
  @UseGuards(GqlAuthGuard)
  async createTeamMember(
    @Args('input') input: CreateTeamMemberInput,
  ): Promise<TeamMemberModel> {
    return this.teamService.createTeamMember(input);
  }

  @Mutation(() => TeamMemberModel)
  @UseGuards(GqlAuthGuard)
  async updateTeamMember(
    @Args('id', { type: () => ID }) id: string,
    @Args('input') input: UpdateTeamMemberInput,
  ): Promise<TeamMemberModel> {
    return this.teamService.updateTeamMember(id, input);
  }

  @Mutation(() => Boolean)
  @UseGuards(GqlAuthGuard)
  async deleteTeamMember(
    @Args('id', { type: () => ID }) id: string,
  ): Promise<boolean> {
    return this.teamService.deleteTeamMember(id);
  }
}
