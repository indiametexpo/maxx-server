import { UseGuards } from '@nestjs/common';
import { Args, ID, Int, Mutation, Query, Resolver } from '@nestjs/graphql';
import { ContactStatus } from '@prisma/client';
import { GqlAuthGuard } from '../auth/gql-auth.guard';
import {
  CreateContactSubmissionInput,
  UpdateContactSubmissionInput,
} from './contact.inputs';
import { ContactService } from './contact.service';
import {
  ContactSubmissionModel,
  PaginatedContactSubmissions,
} from './contact.types';

@Resolver(() => ContactSubmissionModel)
export class ContactResolver {
  constructor(private readonly contactService: ContactService) {}

  @Mutation(() => ContactSubmissionModel)
  async submitContactForm(
    @Args('input') input: CreateContactSubmissionInput,
  ): Promise<ContactSubmissionModel> {
    return this.contactService.submitContactForm(input);
  }

  @Query(() => PaginatedContactSubmissions)
  @UseGuards(GqlAuthGuard)
  async adminContactSubmissions(
    @Args('page', { type: () => Int, nullable: true, defaultValue: 1 })
    page?: number,
    @Args('pageSize', { type: () => Int, nullable: true, defaultValue: 25 })
    pageSize?: number,
    @Args('status', { type: () => ContactStatus, nullable: true })
    status?: ContactStatus,
    @Args('search', { nullable: true }) search?: string,
  ): Promise<PaginatedContactSubmissions> {
    return this.contactService.adminContactSubmissions({
      page,
      pageSize,
      status,
      search,
    });
  }

  @Query(() => ContactSubmissionModel, { nullable: true })
  @UseGuards(GqlAuthGuard)
  async adminContactSubmission(
    @Args('id', { type: () => ID }) id: string,
  ): Promise<ContactSubmissionModel | null> {
    return this.contactService.adminContactSubmission(id);
  }

  @Mutation(() => ContactSubmissionModel)
  @UseGuards(GqlAuthGuard)
  async updateContactSubmission(
    @Args('id', { type: () => ID }) id: string,
    @Args('input') input: UpdateContactSubmissionInput,
  ): Promise<ContactSubmissionModel> {
    return this.contactService.updateContactSubmission(id, input);
  }

  @Mutation(() => Boolean)
  @UseGuards(GqlAuthGuard)
  async deleteContactSubmission(
    @Args('id', { type: () => ID }) id: string,
  ): Promise<boolean> {
    return this.contactService.deleteContactSubmission(id);
  }
}
