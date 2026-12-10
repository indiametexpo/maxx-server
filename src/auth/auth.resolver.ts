import { UseGuards } from '@nestjs/common';
import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import { AuthService } from './auth.service';
import { AdminUserModel, AuthPayload, LoginInput } from './auth.types';
import { CurrentUser } from './current-user.decorator';
import { GqlAuthGuard } from './gql-auth.guard';

@Resolver()
export class AuthResolver {
  constructor(private readonly authService: AuthService) {}

  @Mutation(() => AuthPayload)
  async login(@Args('input') input: LoginInput): Promise<AuthPayload> {
    return this.authService.login(input);
  }

  @Query(() => AdminUserModel)
  @UseGuards(GqlAuthGuard)
  async me(@CurrentUser() user: AdminUserModel): Promise<AdminUserModel> {
    return this.authService.me(user.id);
  }
}
